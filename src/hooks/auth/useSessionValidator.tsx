"use client";
import { useLocalStorageContext } from "@/context/LocalStorageContext";

export const useSessionValidator = () => {
    const { profile } = useLocalStorageContext();

    const sessionId = profile?.sessionId || "";
    const hasAccount = Boolean(
        sessionId ||
        profile?.accessToken ||
        profile?.activeAccountId ||
        (Array.isArray(profile?.accounts) && profile.accounts.length > 0)
    );

    return { sessionValid: hasAccount, sessionId };
};