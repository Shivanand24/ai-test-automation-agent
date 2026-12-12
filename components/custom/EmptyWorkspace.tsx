"use client";

import Image from "next/image";
import React from "react";
import { Button } from "../ui/button";
import { Link as LinkIcon } from "lucide-react";

type EmptyWorkspaceProps = {
    onConnect?: () => void;
    isGithubConnected?: boolean;
};

function EmptyWorkspace({ onConnect, isGithubConnected }: EmptyWorkspaceProps) {
    return (
        <div className="flex flex-col mt-10 items-center justify-center">
            <Image
                src="/folder.png"
                alt="folder"
                width={70}
                height={70}
            />

            <h2 className="font-medium text-2xl mt-5 mb-4">
                No Repository Connected
            </h2>

            <p className="text-center mx-10 text-gray-400">
                {isGithubConnected
                    ? "Your GitHub account is connected. Click \"+Add Repo\" above to select a repository."
                    : "Connect your GitHub account and add a repository to generate and run test cases."}
            </p>

            {!isGithubConnected && (
                <Button className="mt-5" onClick={onConnect}>
                    <LinkIcon className="h-4 w-4 mr-2" />
                    Connect Repository
                </Button>
            )}
        </div>
    );
}

export default EmptyWorkspace;
