import React, { useMemo, useState } from "react";
import { TestCase } from "./UserRepoList";

import { Checkbox } from "../ui/checkbox";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

import { RefreshCw, Play, Terminal, ExternalLink } from "lucide-react";
import TestCaseSettingDialog from "./TestCaseSettingDialog";
import TestCaseExecutionModel from "./TestCaseExecutionModel";

type Props = {
    testCases: TestCase[];
    defaultTargetDomain?: string;
    onReload: () => void;
};

function TestCaseList({ testCases, defaultTargetDomain, onReload }: Props) {
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [isExecutionModelOpen, setIsExecutionModelOpen] = useState(false);
    const [viewingLogsTestCase, setViewingLogsTestCase] = useState<TestCase | null>(null);

    const selectedTestCases = useMemo(
        () => testCases.filter((tc) => selectedIds.includes(tc.id)),
        [testCases, selectedIds]
    );

    const handleSelectTestCase = (checked: boolean | string, testCase: TestCase) => {
        if (checked === true) {
            setSelectedIds((prev) => (prev.includes(testCase.id) ? prev : [...prev, testCase.id]));
        } else {
            setSelectedIds((prev) => prev.filter((id) => id !== testCase.id));
        }
    };

    return (
        <div>
            <div className="flex items-center justify-between">
                <h2 className="font-medium text-primary">
                    Generated Test Cases
                </h2>

                <Button size="sm" onClick={() => onReload()}>
                    <RefreshCw className="h-3 w-3 mr-1" />
                    Refresh
                </Button>
            </div>

            <div className="border rounded-md mt-3">
                {testCases.map((testCase) => (
                    <div
                        key={testCase.id}
                        className="p-4 border-b flex items-center justify-between"
                    >
                        <div className="flex gap-3 items-center">
                            <Checkbox
                                checked={selectedIds.includes(testCase.id)}
                                onCheckedChange={(checked) => handleSelectTestCase(checked, testCase)}
                            />

                            <div>
                                <h2 className="font-medium text-gray-900">
                                    {testCase?.title}
                                </h2>

                                <p className="text-xs text-gray-500">
                                    {testCase?.description}
                                </p>
                            </div>
                        </div>

                        <div className="gap-3 flex items-center">
                            <Badge variant="secondary">
                                {testCase?.type}
                            </Badge>

                            {testCase?.status === 'failed' && <Badge variant="destructive" className="bg-red-600 text-white font-normal hover:bg-red-700">{testCase?.status}</Badge>}
                            {testCase?.status === 'passed' && <Badge className="bg-green-700 text-white font-normal hover:bg-green-800">{testCase?.status}</Badge>}
                            {testCase?.status === 'running' && <Badge className="bg-yellow-500 text-white font-normal hover:bg-yellow-600">{testCase?.status}</Badge>}
                            {(testCase?.status === 'generated' || testCase?.status === 'pending' || !testCase?.status) && (
                                <Badge className="bg-gray-100 text-gray-700 font-normal hover:bg-gray-200 capitalize">
                                    {testCase?.status === 'generated' || !testCase?.status ? 'pending' : testCase?.status}
                                </Badge>
                            )}

                            {(testCase?.logs || testCase?.sessionUrl) && (
                                <Button
                                    size="icon"
                                    variant="outline"
                                    title="View last execution logs"
                                    onClick={() => setViewingLogsTestCase(testCase)}
                                >
                                    <Terminal className="h-4 w-4" />
                                </Button>
                            )}

                            <TestCaseSettingDialog testCase={testCase} setReload={onReload} />
                        </div>
                    </div>
                ))}

                <div className="p-4 bg-gray-50 border-t flex items-center justify-between rounded-b-md">
                    <h2 className="font-medium text-gray-700">Run Selected Test Case</h2>
                    <Button
                        disabled={selectedTestCases.length === 0}
                        className="bg-green-700 hover:bg-green-800 text-white"
                        onClick={() => setIsExecutionModelOpen(true)}
                    >
                        <Play className="h-4 w-4 mr-2" />
                        Run Selected
                    </Button>
                </div>
            </div>

            {isExecutionModelOpen && (
                <TestCaseExecutionModel
                    isOpen={isExecutionModelOpen}
                    onOpenChange={setIsExecutionModelOpen}
                    selectedTestCases={selectedTestCases}
                    defaultTargetDomain={defaultTargetDomain}
                    onReload={onReload}
                />
            )}

            <Dialog
                open={Boolean(viewingLogsTestCase)}
                onOpenChange={(open) => {
                    if (!open) setViewingLogsTestCase(null);
                }}
            >
                <DialogContent className="max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>{viewingLogsTestCase?.title} — Last Execution Logs</DialogTitle>
                        <DialogDescription>
                            Status: {viewingLogsTestCase?.status || "unknown"}
                        </DialogDescription>
                    </DialogHeader>

                    {viewingLogsTestCase?.sessionUrl && (
                        <a
                            href={viewingLogsTestCase.sessionUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                        >
                            Open Browserbase Session Replay <ExternalLink className="h-3 w-3" />
                        </a>
                    )}

                    <div className="bg-[#0a0a0a] text-gray-200 rounded-lg p-4 font-mono text-xs max-h-80 overflow-y-auto whitespace-pre-wrap">
                        {viewingLogsTestCase?.logs || "No logs recorded for this test case yet."}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default TestCaseList;
