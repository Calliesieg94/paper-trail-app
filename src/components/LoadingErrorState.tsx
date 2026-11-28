import React, { useState } from "react";
import { AlertCircle, RefreshCw, Database } from "lucide-react";
import { LoadProgress } from "../services/dataLoader";
import { Footer } from "./Footer";

interface LoadingScreenProps {
  progress: LoadProgress;
  baseUrl: string;
}

export function LoadingScreen({ progress, baseUrl }: LoadingScreenProps) {
  const percent =
    progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7FB]">
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg rounded-[14px] border border-[#E3E6EE] bg-white p-8">
          <div className="mb-6">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-[#111827]">
              Paper Trail
            </h1>
            <p className="mt-0.5 text-sm font-medium text-[#374151]">
              Follow Congress's stock trades back to the filings.
            </p>
            <p className="mt-2 text-xs text-[#4B5563]">
              Loading public congressional financial disclosures and analytical
              signals from GitHub.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-medium text-[#374151]">
              <span>{progress.stage}</span>
              <span className="tabular-nums">
                {progress.completed} / {progress.total} files ({percent}%)
              </span>
            </div>

            <div
              className="h-2 w-full overflow-hidden rounded-full bg-[#ECEEF4]"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-[#2A9D8F] transition-all duration-200"
                style={{ width: `${Math.max(4, percent)}%` }}
              />
            </div>

            <p className="truncate pt-1 text-xs text-[#6B7280]" title={baseUrl}>
              Source: {baseUrl}
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

interface ErrorScreenProps {
  error: string;
  baseUrl: string;
  onRetry: () => void;
  onChangeBaseUrl: (newUrl: string) => void;
}

export function ErrorScreen({
  error,
  baseUrl,
  onRetry,
  onChangeBaseUrl,
}: ErrorScreenProps) {
  const isPlaceholder = baseUrl.includes("YOUR-GITHUB-USERNAME");
  const [githubUser, setGithubUser] = useState("");
  const [customUrl, setCustomUrl] = useState(baseUrl);
  const [showCustom, setShowCustom] = useState(false);

  const handleApplyGithubUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = githubUser.trim();
    if (!cleaned) return;
    onChangeBaseUrl(
      `https://raw.githubusercontent.com/${cleaned}/congress-trading-data/main/`
    );
  };

  const handleApplyCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customUrl.trim();
    if (!cleaned) return;
    onChangeBaseUrl(cleaned);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7FB]">
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl rounded-[14px] border border-[#E3E6EE] bg-white p-8">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FDF2F2] text-[#991B1B]">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-heading text-xl font-bold text-[#111827]">
                Unable to load disclosure data
              </h1>
              <p className="mt-1 text-sm text-[#4B5563]">
                The app could not fetch the JSON data files from the configured
                GitHub repository.
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] p-3.5 text-xs text-[#374151]">
            <p className="font-medium text-[#111827]">Error details</p>
            <p className="mt-1 break-words font-mono text-[11px] text-[#4B5563]">
              {error}
            </p>
          </div>

          {isPlaceholder && (
            <div className="mt-4 rounded-lg border border-[#E4C065] bg-[#FEF9E7] p-4 text-xs leading-relaxed text-[#422E04]">
              <p className="font-semibold">GitHub repository not configured yet</p>
              <p className="mt-1">
                <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px]">
                  DATA_BASE_URL
                </code>{" "}
                in{" "}
                <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px]">
                  src/config.ts
                </code>{" "}
                still points to{" "}
                <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px]">
                  YOUR-GITHUB-USERNAME
                </code>
                . Update it in <code className="font-mono">src/config.ts</code>{" "}
                or enter your GitHub username below to load your{" "}
                <code className="font-mono">congress-trading-data</code>{" "}
                repository right now.
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1F2937] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827]"
            >
              <RefreshCw className="h-4 w-4" />
              Retry loading data
            </button>

            <button
              type="button"
              onClick={() => setShowCustom((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E6EE] bg-white px-3.5 py-2.5 text-sm font-medium text-[#374151] transition-colors hover:bg-[#F6F7FB]"
            >
              <Database className="h-4 w-4" />
              {showCustom ? "Hide URL override" : "Use custom data URL"}
            </button>
          </div>

          {(isPlaceholder || showCustom) && (
            <div className="mt-6 border-t border-[#E3E6EE] pt-5">
              {isPlaceholder && !showCustom ? (
                <form onSubmit={handleApplyGithubUser} className="space-y-2.5">
                  <label
                    htmlFor="github-username-input"
                    className="block text-xs font-medium text-[#374151]"
                  >
                    Connect your GitHub repository (for this session)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="github-username-input"
                      type="text"
                      value={githubUser}
                      onChange={(e) => setGithubUser(e.target.value)}
                      placeholder="GitHub username (e.g. janedoe)"
                      className="flex-1 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#111827] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="whitespace-nowrap rounded-lg border border-[#111827] bg-white px-4 py-2 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6]"
                    >
                      Load repository
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleApplyCustomUrl} className="space-y-2.5">
                  <label
                    htmlFor="custom-base-url-input"
                    className="block text-xs font-medium text-[#374151]"
                  >
                    Raw JSON base URL (must contain manifest.json)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="custom-base-url-input"
                      type="url"
                      value={customUrl}
                      onChange={(e) => setCustomUrl(e.target.value)}
                      placeholder="https://raw.githubusercontent.com/user/congress-trading-data/main/"
                      className="flex-1 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#111827] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="whitespace-nowrap rounded-lg border border-[#111827] bg-white px-4 py-2 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6]"
                    >
                      Load URL
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
