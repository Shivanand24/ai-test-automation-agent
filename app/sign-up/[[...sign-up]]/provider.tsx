"use client"

import React, { useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs';
import axios from 'axios';
import { UserDeatailContext, type UserDetails } from '@/context/UserDeatailContext';

function Provider({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const [userDetails, setUserDetails] = useState<UserDetails | undefined>();
    const [userError, setUserError] = useState<string | null>(null);
    const { user } = useUser();

    useEffect(() => {
        const email = user?.primaryEmailAddress?.emailAddress;
        const name = user?.fullName;
        if (!user || !email) return;

        let cancelled = false;
        const syncUser = async () => {
            try {
                const result = await axios.post('/api/users', { name, email });
                if (!cancelled) {
                    setUserError(null);
                    setUserDetails(result.data?.user || result.data);
                }
            } catch (error: unknown) {
                const err = error as { response?: { data?: { error?: string } }; message?: string };
                const msg = err?.response?.data?.error || err?.message || "Failed to load user profile";
                console.warn("Error syncing user:", msg);
                if (!cancelled) {
                    setUserError(msg);
                }
            }
        };

        syncUser();
        return () => {
            cancelled = true;
        };
    }, [user]);

    return (
        <UserDeatailContext.Provider value={{ userDetails, setUserDetails, userError }}>
            <div>{children}</div>
        </UserDeatailContext.Provider>
    )
}

export default Provider
