import { Component, type ErrorInfo, type ReactNode } from 'react';
import { downloadBackupJson, exportBackupPayload } from '../db/backup';
import { recordDiagnostic } from '../db/diagnostics';
import { isQuotaExceededError } from '../db/storageHealth';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  backupStatus: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    backupStatus: null,
  };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    const message = error instanceof Error ? error.message : '予期しないエラーが発生しました';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // 個人利用PWAのため外部送信は行わず、ローカル診断ログへ記録する
    const kind = isQuotaExceededError(error) ? 'storage' : 'error';
    const stackHead = info.componentStack?.trim().split('\n')[0] ?? '';
    recordDiagnostic('error', kind, `${error.message}${stackHead ? ` (${stackHead.trim()})` : ''}`);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleEmergencyBackup = async () => {
    try {
      const payload = await exportBackupPayload();
      downloadBackupJson(payload);
      this.setState({ backupStatus: 'バックアップJSONを保存しました' });
    } catch {
      this.setState({ backupStatus: 'バックアップの書き出しに失敗しました' });
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="mx-auto flex h-[100dvh] w-full max-w-[480px] flex-col items-center justify-center bg-obsidian px-6 text-chalk lg:max-w-[540px]">
        <div className="w-full space-y-4 rounded-[12px] border border-hairline bg-panel p-5 shadow-xl">
          <div className="space-y-1">
            <h1 className="text-[17px] font-bold text-chalk">画面の表示中にエラーが発生しました</h1>
            <p className="text-[12px] leading-relaxed text-pewter">
              保存済みの実戦データは端末内（IndexedDB）に保持されています。再読み込みで復旧しない場合は、先にバックアップを保存してください。
            </p>
          </div>

          {this.state.errorMessage && (
            <div className="rounded-[8px] border border-crimson/40 bg-crimson/10 px-3 py-2 font-mono text-[11px] break-all text-crimson">
              {this.state.errorMessage}
            </div>
          )}

          {this.state.backupStatus && (
            <p className="text-[12px] font-medium text-jade">{this.state.backupStatus}</p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="h-11 w-full rounded-[8px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed"
            >
              アプリを再読み込み
            </button>
            <button
              type="button"
              onClick={() => void this.handleEmergencyBackup()}
              className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian text-[13px] font-semibold text-chalk active:bg-panel-raised"
            >
              緊急バックアップ（JSON）を保存
            </button>
          </div>
        </div>
      </div>
    );
  }
}
