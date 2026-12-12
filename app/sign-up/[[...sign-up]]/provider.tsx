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
                    setUserDetails(result.data?.user || result.data);
                }
            } catch (error) {
                console.error("Error creating user:", error);
            }
        };

        syncUser();
        return () => {
            cancelled = true;
        };
    }, [user]);

    return (
        <UserDeatailContext.Provider value={{ userDetails, setUserDetails }}>
            <div>{children}</div>
        </UserDeatailContext.Provider>
    )
}

export default Provider
