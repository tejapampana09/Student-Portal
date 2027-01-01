import axios from "axios";
import * as cheerio from "cheerio";
import { CookieJar } from "tough-cookie";
import { wrapper } from "axios-cookiejar-support";
import { NextRequest, NextResponse } from "next/server";
import { useMongo } from "@/lib/database/useMongo";
import { solveCaptcha } from "@/lib/captcha";
import { isValidPassword } from "@/validators/auth/forgot";
import { PARAMETERS } from "@/shared/utils/messages";
import { userBlockedResponse } from "@/server/utils/responses";
import {
    decryptData,
    encryptData,
    enforceRateLimit,
    errorResponse,
    isBlocked,
} from "@/server/utils/functions";

const ORIGIN = "https://student.srmap.edu.in";
const ROOT = `${ORIGIN}/srmapstudentcorner`;
const FORGOT_REQUEST_URL = `${ROOT}/StudentPasswordResetInitiate`;
const PASSWORD_CHANGE_URL = `${ROOT}/usermanager/loginmanager/loginmanagerresources.jsp`;
const RESET_COOKIE = "srm_reset_sid";
const CAPTCHA_ATTEMPTS = 3;

function parseReply(raw: unknown): Record<string, unknown> | null {
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        return raw as Record<string, unknown>;
    }
    if (typeof raw !== "string") return null;
    for (const candidate of [raw.trim(), raw.replace(/<[^>]+>/g, "").trim()]) {
        if (!candidate) continue;
        try {
            const parsed: unknown = JSON.parse(candidate);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                return parsed as Record<string, unknown>;
            }
        } catch {
            continue;
        }
    }
    return null;
}

function readResetSession(req: NextRequest, username: string): string | null {
    const token = req.cookies.get(RESET_COOKIE)?.value;
    if (!token) return null;
    try {
        const data = decryptData(token) as { username?: string; sessionId?: string };
        if (data?.username === username && typeof data.sessionId === "string" && data.sessionId) {
            return data.sessionId;
        }
    } catch {
        return null;
    }
    return null;
}

export async function POST(req: NextRequest) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
    const rate = await enforceRateLimit(`forgot:ip:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
        return NextResponse.json(
            { success: false, message: "Too many password reset requests. Try again later." },
            { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
        );
    }

    let body: Record<string, unknown> = {};
    try {
        body = (await req.json()) as Record<string, unknown>;
    } catch {
        body = {};
    }

    const type = typeof body.type === "string" ? body.type : "";
    const username = typeof body.username === "string" ? body.username.trim().toUpperCase() : "";

    if (!username || !["initiate", "change"].includes(type)) {
        return errorResponse(PARAMETERS);
    }

    try {
        if (await isBlocked(username)) {
            return userBlockedResponse();
        }

        if (type === "initiate") {
            let sawCaptchaFail = false;

            for (let attempt = 0; attempt < CAPTCHA_ATTEMPTS; attempt += 1) {
                const jar = new CookieJar();
                const session = wrapper(axios.create({ jar, timeout: 15000, validateStatus: () => true }));
                session.defaults.headers["User-Agent"] = "Mozilla/5.0";

                await session.get(`${ROOT}/`);
                const captchaResponse = await session.get(`${ROOT}/captchas`, { responseType: "arraybuffer" });
                const captchaBuffer = Buffer.from(captchaResponse.data);
                const captchaText = await solveCaptcha(captchaBuffer);

                if (!captchaText) {
                    sawCaptchaFail = true;
                    continue;
                }

                const payload = new URLSearchParams({
                    ccode: captchaText,
                    txtAuthKey: "",
                    txtUserName: username,
                });

                const response = await session.post(FORGOT_REQUEST_URL, payload.toString(), {
                    headers: {
                        "Content-Type": "application/x-www-form-urlencoded",
                        Origin: ORIGIN,
                        Referer: `${ROOT}/`,
                    },
                });
                const html = String(response.data || "");
                const $ = cheerio.load(html);
                const title = $("title").text().trim();

                if (title.includes("Password Reset")) {
                    const cookies = await jar.getCookies(FORGOT_REQUEST_URL);
                    const jsession = cookies.find((c) => c.key === "JSESSIONID")?.value;
                    const res = NextResponse.json({
                        success: true,
                        message: "OTP sent to your registered email / phone!",
                    });
                    if (jsession) {
                        res.cookies.set(RESET_COOKIE, encryptData({ username, sessionId: jsession }), {
                            httpOnly: true,
                            sameSite: "lax",
                            secure: process.env.NODE_ENV === "production",
                            maxAge: 600,
                            path: "/api/auth/forgot",
                        });
                    }
                    return res;
                }

                if (title.includes("Student Login")) {
                    return errorResponse(
                        "The college site did not send an OTP. You may have reached today's OTP limit.",
                        {},
                        429
                    );
                }
            }

            return errorResponse(
                sawCaptchaFail
                    ? "Could not solve captcha right now. Please try again."
                    : "The college site did not send an OTP. Please try again.",
                {},
                502
            );
        }

        const newpass = typeof body.newpass === "string" ? body.newpass : "";
        const otp = typeof body.otp === "string" ? body.otp.trim() : "";

        if (!otp || !newpass) {
            return errorResponse(PARAMETERS);
        }

        const [valid, validationErr] = isValidPassword(newpass);
        if (!valid) {
            return errorResponse(validationErr || "Password does not meet requirements.", { failed: validationErr }, 422);
        }

        const resetSessionId = readResetSession(req, username);
        if (!resetSessionId) {
            return errorResponse("Reset session expired. Please request a new OTP.", {}, 400);
        }

        const payload = new URLSearchParams({
            cpassword: newpass,
            ids: "1",
            txtUserName: username,
            passwordotp: otp,
        });

        const response = await axios.post(PASSWORD_CHANGE_URL, payload.toString(), {
            timeout: 15000,
            validateStatus: () => true,
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "User-Agent": "Mozilla/5.0",
                Origin: ORIGIN,
                Referer: FORGOT_REQUEST_URL,
                Cookie: `JSESSIONID=${resetSessionId}`,
            },
        });

        const reply = parseReply(response.data);
        if (String(reply?.resultstatus ?? "").trim() === "1") {
            // Keep encrypted portal_password in sync so background auto-reconnect keeps working seamlessly.
            if (process.env.MONGO_URI) {
                try {
                    const initDb = await useMongo();
                    const users = initDb.db("college_db").collection("users");
                    await users.updateOne(
                        { username },
                        { $set: { portal_password: encryptData(newpass), session_id: "" } }
                    );
                } catch (syncErr) {
                    console.warn("[auth/forgot] Could not sync updated password to DB:", syncErr);
                }
            }

            const res = NextResponse.json({
                success: true,
                message: "Password changed successfully!",
            });
            res.cookies.set(RESET_COOKIE, "", {
                httpOnly: true,
                sameSite: "lax",
                secure: process.env.NODE_ENV === "production",
                maxAge: 0,
                path: "/api/auth/forgot",
            });
            return res;
        }

        const serverMsg =
            typeof reply?.result === "string"
                ? reply.result.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
                : "";
        return errorResponse(serverMsg || "OTP did not match. Please check and try again.", {}, 401);
    } catch (err) {
        console.log("Error From /api/auth/forgot:- ", err);
        return errorResponse(undefined, {}, 500);
    }
}