"use client";

import Image from "next/image";
import React, { useContext, useEffect, useState } from "react";
import { UserDeatailContext } from "@/context/UserDeatailContext";
import EmptyWorkspace from "./EmptyWorkspace";
import UserRepoList, { type UserRepo } from "./UserRepoList";
import axios from "axios";
import RepoDialog from "./RepoDialog";

function WorkspaceBody() {
  const { userDetails } = useContext(UserDeatailContext);
  const [isGithubConnected, setIsGithubConnected] = useState(false);
  const [isRepoDialogOpen, setIsRepoDialogOpen] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [userRepoList, setUserRepoList] = useState<UserRepo[]>([]);

  const getUserAddedRepoList = async (userId?: number) => {
    const targetUserId = userId ?? userDetails?.id;
    if (!targetUserId) return;
    try {
      const result = await axios.get('/api/user-repo?userId=' + targetUserId);
      setUserRepoList(Array.isArray(result.data) ? result.data : []);
    } catch (e) {
      console.error(e);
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
          setUserRepoList(Array.isArray(result.data) ? result.data : []);
        }
      } catch (e) {
        console.error(e);
      }
    };
    fetchUserRepos();
    return () => {
      cancelled = true;
    };
  }, [userDetails?.id]);

  const onAddRepo = () => {
    window.location.href = '/api/github';
  };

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

      {/* OAuth Error Banner */}
      {oauthError && (
        <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 10, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span>GitHub connection failed ({oauthError}). Verify GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env.</span>
          <button
            type="button"
            onClick={() => setOauthError(null)}
            style={{ background: 'transparent', border: 'none', color: '#fca5a5', cursor: 'pointer', fontWeight: 600 }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* GitHub Card */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderRadius: 14, background: '#111113', border: '1px solid rgba(255,255,255,0.07)', marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 10, background: 'rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Image
              src="/github.png"
              alt="github"
              width={26}
              height={26}
            />
          </div>

          <div>
            <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0, color: '#fafafa' }}>
              Connect GitHub &amp; Add Repository
            </h2>
            <p style={{ fontSize: 12, color: '#71717a', margin: '2px 0 0' }}>Link your repo to start generating AI-powered test cases</p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {!isGithubConnected && (
            <button
              onClick={onAddRepo}
              style={{ padding: '8px 14px', background: 'rgba(255,255,255,0.06)', color: '#e4e4e7', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}
            >
              Setup
            </button>
          )}
          <RepoDialog
            isOpen={isRepoDialogOpen}
            onOpenChange={setIsRepoDialogOpen}
            isGithubConnected={isGithubConnected}
            onConnectGithub={onAddRepo}
            setRefreshPage={() => getUserAddedRepoList()}
          />
        </div>
      </div>

      {!userRepoList || userRepoList.length === 0 ? (
        <div style={{ marginTop: 24, borderRadius: 14, background: '#111113', border: '1px solid rgba(255,255,255,0.07)', padding: 32 }}>
          <EmptyWorkspace onConnect={onAddRepo} isGithubConnected={isGithubConnected} />
        </div>
      ) : (
        <UserRepoList repoList={userRepoList} setReload={() => getUserAddedRepoList()} />
      )}
    </div>
  );
}

export default WorkspaceBody;
