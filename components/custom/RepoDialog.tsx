import React, { useMemo, useContext, useEffect, useState } from 'react'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from '../ui/button'
import { Badge } from '../ui/badge'
import axios from 'axios'
import { Input } from '../ui/input'
import { UserDeatailContext } from '@/context/UserDeatailContext'

export type Repo = {
    id: number;
    name: string;
    full_name: string;
    url: string;
    fork: boolean;
    language: string;
    private: boolean;
    created_at: string;
    updated_at: string;
    owner: string;
    owner_id: number;
    description: string;
    default_branch: string;
    license: string;
}

type RepoDialogProps = {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    isGithubConnected: boolean;
    onConnectGithub: () => void;
    addedRepoIds?: number[];
    setRefreshPage: (refresh: boolean) => void;
};

function RepoDialog({
    isOpen,
    onOpenChange,
    isGithubConnected,
    onConnectGithub,
    addedRepoIds = [],
    setRefreshPage,
}: RepoDialogProps) {
    const [repoList, setRepoList] = useState<Repo[]>([])
    const [selectedRepo, setSelectedRepo] = useState<Repo | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const { userDetails } = useContext(UserDeatailContext);
    const [loadingRepos, setLoadingRepos] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen || !isGithubConnected) return;

        let cancelled = false;
        const fetchRepos = async () => {
            try {
                setLoadingRepos(true);
                setErrorMsg(null);
                const result = await axios.get('/api/github/repos');
                if (!cancelled && Array.isArray(result.data)) {
                    setRepoList(result.data);
                }
            } catch (error: unknown) {
                console.error("Failed to fetch GitHub repos:", error);
                if (!cancelled) {
                    setErrorMsg("Could not load repositories. Try reconnecting GitHub.");
                }
            } finally {
                if (!cancelled) {
                    setLoadingRepos(false);
                }
            }
        };

        fetchRepos();
        return () => {
            cancelled = true;
        };
    }, [isOpen, isGithubConnected]);

    const filteredRepoList = useMemo(() => {
        const q = searchTerm.toLowerCase().trim();
        if (!q) {
            return repoList;
        }
        return repoList.filter(repo =>
            repo.full_name.toLowerCase().includes(q) || repo.name.toLowerCase().includes(q)
        );
    }, [repoList, searchTerm])

    const saveRepoToDB = async () => {
        if (!selectedRepo || !userDetails?.id) return;

        try {
            setSaving(true);
            setErrorMsg(null);
            await axios.post('/api/user-repo', {
                repoId: selectedRepo.id,
                userId: userDetails.id,
                name: selectedRepo.name,
                full_name: selectedRepo.full_name,
                private_: selectedRepo.private,
                html_url: selectedRepo.url,
                description: selectedRepo.description,
                language: selectedRepo.language,
                updated_at: selectedRepo.updated_at,
                owner: selectedRepo.owner,
                default_branch: selectedRepo.default_branch,
            });

            onOpenChange(false);
            setSelectedRepo(null);
            setRefreshPage(true);
        } catch (error: unknown) {
            console.error("Failed to save repository:", error);
            setErrorMsg("Failed to add repository. Please try again.");
        } finally {
            setSaving(false);
        }
    }

    const handleTriggerClick = () => {
        if (!isGithubConnected) {
            onConnectGithub();
            return;
        }
        onOpenChange(true);
    };

    return (
        <>
            <Button
                type="button"
                onClick={handleTriggerClick}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 rounded-lg cursor-pointer"
            >
                +Add Repo
            </Button>

            <Dialog open={isOpen} onOpenChange={onOpenChange}>
                <DialogContent className="sm:max-w-lg overflow-hidden">
                    <DialogHeader>
                        <DialogTitle>Add Repository</DialogTitle>
                        <DialogDescription>
                            Search and select one of your GitHub repositories.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="w-full min-w-0">
                        <Input
                            placeholder='Search Repos by name ..'
                            value={searchTerm}
                            onChange={(event) => setSearchTerm(event.target.value)}
                        />
                        {!userDetails?.id && (
                            <p className="text-xs text-amber-600 mt-2">
                                Waiting for user profile database sync. If this persists, verify your database connection.
                            </p>
                        )}
                        {errorMsg && (
                            <div className="flex items-center justify-between mt-2">
                                <p className="text-xs text-red-600">{errorMsg}</p>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={onConnectGithub}
                                >
                                    Reconnect GitHub
                                </Button>
                            </div>
                        )}
                        {/* Repo list */}
                        <ul className="w-full max-h-60 overflow-y-auto overflow-x-hidden border rounded-xl mt-4">
                            {loadingRepos ? (
                                <li className="p-4 text-sm text-gray-500">Loading repositories...</li>
                            ) : filteredRepoList.length === 0 ? (
                                <li className="p-4 text-sm text-gray-500">No repositories found.</li>
                            ) : (
                                filteredRepoList.map((repo) => {
                                    const isAlreadyAdded = addedRepoIds.includes(repo.id);
                                    return (
                                        <li
                                            key={repo.id}
                                            className={`p-4 border-b hover:bg-gray-100 cursor-pointer flex items-center justify-between gap-2 min-w-0 ${selectedRepo?.id === repo.id ? "bg-gray-100 font-medium" : ""}`}
                                            onClick={() => setSelectedRepo(repo)}
                                        >
                                            <span className="truncate min-w-0">{repo.full_name}</span>
                                            {isAlreadyAdded && (
                                                <Badge variant="secondary" className="text-[10px] shrink-0">
                                                    Added
                                                </Badge>
                                            )}
                                        </li>
                                    );
                                })
                            )}
                        </ul>
                    </div>
                    <DialogFooter className="flex flex-wrap items-center justify-between sm:justify-between gap-3 w-full min-w-0">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={onConnectGithub}
                            className="text-xs text-gray-500"
                        >
                            Switch GitHub Account
                        </Button>
                        <div className="flex gap-2">
                            <DialogClose asChild>
                                <Button variant="outline">Cancel</Button>
                            </DialogClose>
                            <Button
                                onClick={saveRepoToDB}
                                disabled={!selectedRepo || !userDetails?.id || saving}
                            >
                                {saving ? "Adding..." : "Add Repo"}
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}

export default RepoDialog
