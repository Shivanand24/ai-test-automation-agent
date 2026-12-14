"use client";

import React, { useContext, useEffect, useState } from "react";
import { UserDeatailContext } from "@/context/UserDeatailContext";
import EmptyWorkspace from "./EmptyWorkspace";
import UserRepoList, { type UserRepo } from "./UserRepoList";
import axios from "axios";
import RepoDialog from "./RepoDialog";

function WorkspaceBody() {
  const { userDetails, userError } = useContext(UserDeatailContext);
  const [isGithubConnected, setIsGithubConnected] = useState(false);
  const [isRepoDialogOpen, setIsRepoDialogOpen] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [repoLoadError, setRepoLoadError] = useState<string | null>(null);
  const [userRepoList, setUserRepoList] = useState<UserRepo[]>([]);

  const getUserAddedRepoList = async (userId?: number) => {
    const targetUserId = userId ?? userDetails?.id;
    if (!targetUserId) return;
    try {
      setRepoLoadError(null);
      const result = await axios.get('/api/user-repo?userId=' + targetUserId);
      setUserRepoList(Array.isArray(result.data) ? result.data : []);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } }; message?: string };
      setRepoLoadError(err?.response?.data?.error || err?.message || "Failed to load repositories");
    }
  };

  useEffect(() => {
    let cancelled = false;
    const fetchGithubStatus = async () => {
      try {
        const res = await axios.get('/api/github/token');
        const connected = Boolean(res.data?.connected);
        if (!cancelled) {
          setIsGithubConnected(connected);

          const params = new URLSearchParams(window.location.search);
          const errorParam = params.get('error');
          const reasonParam = params.get('reason');
          if (errorParam) {
            setOauthError(reasonParam ? `${errorParam}: ${reasonParam}` : errorParam);
            window.history.replaceState({}, '', '/workspace');
          } else if (connected && params.get('addRepo') === '1') {
            setIsRepoDialogOpen(true);
            window.history.replaceState({}, '', '/workspace');
          }
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchGithubStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const userId = userDetails?.id;
    if (!userId) return;
    let cancelled = false;
    const fetchUserRepos = async () => {
      try {
        const result = await axios.get('/api/user-repo?userId=' + userId);
        if (!cancelled) {
          setRepoLoadError(null);
          setUserRepoList(Array.isArray(result.data) ? result.data : []);
        }
      } catch (e: unknown) {
        const err = e as { response?: { data?: { error?: string } }; message?: string };
        if (!cancelled) {
          setRepoLoadError(err?.response?.data?.error || err?.message || "Failed to load repositories");
        }
      }
    };
    fetchUserRepos();
    return () => {
      cancelled = true;
    };
  }, [userDetails?.id]);

  const onConnectGithub = () => {
    window.location.href = '/api/github';
  };

  const handleOpenAddRepo = () => {
    if (!isGithubConnected) {
      onConnectGithub();
      return;
    }
    setIsRepoDialogOpen(true);
  };

  const activeError = oauthError || userError || repoLoadError;
  const addedRepoIds = userRepoList.map((r) => r.repoId);

  return (
    <div style={{ minHeight: '100vh', background: '#09090b', color: '#fafafa', padding: '32px 32px' }}>
      {/* Heading */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h2 style={{ fontSize: 28, fontWeight: 700, margin: 0, letterSpacing: '-0.02em', color: '#fafafa' }}>
          Workspace
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 14px', borderRadius: 999, background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.3)', color: '#a5b4fc', fontSize: 13, fontWeight: 500 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#6366f1', display: 'inline-block' }} />
          {userDetails?.credits ?? 1000} Credits Remaining
        </div>
      </div>

      {/* Error Banner */}
      {activeError && (
        <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 10, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span>
            {oauthError
              ? `GitHub connection failed (${oauthError}). Verify GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env.`
              : `Backend error: ${activeError}`}
          </span>
          {oauthError && (
            <button
              type="button"
              onClick={() => setOauthError(null)}
              style={{ background: 'transparent', border: 'none', color: '#fca5a5', cursor: 'pointer', fontWeight: 600 }}
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* GitHub Card */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderRadius: 14, background: '#111113', border: '1px solid rgba(255,255,255,0.07)', marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 10, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg
              aria-label="GitHub"
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="#ffffff"
            >
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
            </svg>
          </div>

          <div>
            <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0, color: '#fafafa' }}>
              Connect GitHub &amp; Add Repository
            </h2>
            <p style={{ fontSize: 12, color: '#71717a', margin: '2px 0 0' }}>Link your repo to start generating AI-powered test cases</p>
          </div>
        </div>

        <RepoDialog
          isOpen={isRepoDialogOpen}
          onOpenChange={setIsRepoDialogOpen}
          isGithubConnected={isGithubConnected}
          onConnectGithub={onConnectGithub}
          addedRepoIds={addedRepoIds}
          setRefreshPage={() => getUserAddedRepoList()}
        />
      </div>

      {!userRepoList || userRepoList.length === 0 ? (
        <div style={{ marginTop: 24, borderRadius: 14, background: '#111113', border: '1px solid rgba(255,255,255,0.07)', padding: 32 }}>
          <EmptyWorkspace onAddRepo={handleOpenAddRepo} isGithubConnected={isGithubConnected} />
        </div>
      ) : (
        <UserRepoList repoList={userRepoList} setReload={() => getUserAddedRepoList()} />
      )}
    </div>
  );
}

export default WorkspaceBody;
