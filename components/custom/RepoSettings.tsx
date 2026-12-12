import React, { useState } from 'react'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from '../ui/button'
import { Settings2 } from 'lucide-react'
import { Input } from '../ui/input'
import { UserRepo } from './UserRepoList'
import axios from 'axios'

type Props = {
    repo: UserRepo,
    setReload?: () => void
}

function RepoSettings({ repo, setReload }: Props) {
    const [isOpen, setIsOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [repoSettings, setRepoSettings] = useState({
        targetDomain: repo?.targetDomain ?? '',
        globalInstruction: repo?.globalInstruction ?? ''
    });

    const handleOpenChange = (open: boolean) => {
        if (open) {
            setRepoSettings({
                targetDomain: repo?.targetDomain ?? '',
                globalInstruction: repo?.globalInstruction ?? ''
            });
        }
        setIsOpen(open);
    };

    const handleSave = async () => {
        try {
            setSaving(true);
            await axios.post('/api/user-repo/settings', {
                repoId: repo.repoId,
                id: repo.id,
                userId: repo.userId,
                targetDomain: repoSettings.targetDomain,
                globalInstruction: repoSettings.globalInstruction
            });
            setIsOpen(false);
            setReload?.();
        } catch (error: unknown) {
            console.error("Failed to save repo settings:", error);
        } finally {
            setSaving(false);
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-gray-900">
                    <Settings2 className="h-4 w-4 mr-1" /> Project Configuration
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex gap-2 items-center">
                        <Settings2 className="text-primary h-5 w-5" />
                        Project / Repository Settings
                    </DialogTitle>
                    <DialogDescription>
                        Configure project-level defaults used during script generation and execution.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-4 py-2">
                    <div>
                        <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">APP URL / DEFAULT WEBSITE</label>
                        <Input value={repoSettings?.targetDomain ?? ''}
                            onChange={(e) => setRepoSettings({ ...repoSettings, targetDomain: e.target.value })}
                            placeholder="http://localhost:3000/" className="mt-1" />
                        <p className="text-xs text-gray-500 mt-1">
                            The target address where automated browsers will connect and run test cases.
                        </p>
                    </div>

                    <div>
                        <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">GLOBAL TEST INSTRUCTION</label>
                        <Input value={repoSettings?.globalInstruction ?? ''}
                            onChange={(e) => setRepoSettings({ ...repoSettings, globalInstruction: e.target.value })}
                            placeholder="Setup or teardown instructions..." className="mt-1" />
                        <p className="text-xs text-gray-500 mt-1">
                            Include any authentication credentials, setup, or teardown instructions. These are automatically appended to Groq prompts.
                        </p>
                    </div>
                </div>

                <DialogFooter className="mt-4">
                    <DialogClose asChild>
                        <Button variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button onClick={handleSave} disabled={saving}>
                        {saving ? "Saving..." : "Save Configuration"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default RepoSettings
