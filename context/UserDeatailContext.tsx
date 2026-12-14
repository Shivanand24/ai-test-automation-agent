import { createContext, type Dispatch, type SetStateAction } from "react";

export type UserDetails = {
    id: number;
    name: string | null;
    email: string;
    credits: number;
    createdAt?: string | Date;
};

export type UserDetailContextType = {
    userDetails: UserDetails | undefined;
    setUserDetails: Dispatch<SetStateAction<UserDetails | undefined>>;
    userError: string | null;
};

export const UserDeatailContext = createContext<UserDetailContextType>({
    userDetails: undefined,
    setUserDetails: () => {},
    userError: null,
});
