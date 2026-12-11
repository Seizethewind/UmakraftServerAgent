import {useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {AgentProfileView} from './components/AgentProfileView.tsx';
import {WebChatCloudIcon} from './components/AppIcons.tsx';
import {ApiKeysView} from './components/ApiKeysView.tsx';
import {BootSplash} from './components/BootSplash.tsx';
import {CodingAgentView} from './components/CodingAgentView.tsx';
import {ConfiguredSystemsView} from './components/ConfiguredSystemsView.tsx';
import {ConversationConsole} from './components/ConversationConsole.tsx';
import {DocsView} from './components/DocsView.tsx';
import {LauncherHome} from './components/LauncherHome.tsx';
import {LiveMonitorView} from './components/LiveMonitorView.tsx';
import {MemoryBlueprintView} from './components/MemoryBlueprintView.tsx';
import {RolesView} from './components/RolesView.tsx';
import {RosterView} from './components/RosterView.tsx';
import {SettingsView} from './components/SettingsView.tsx';
import {TopGearBar} from './components/TopGearBar.tsx';
import {useConversationSession} from './hooks/useConversationSession.ts';
import {useSystemProbe} from './hooks/useSystemProbe.ts';
import type {AppView, ConfiguredSystemId} from './types/system.ts';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [configTab, setConfigTab] = useState<ConfiguredSystemId>('discord');
  const systemProbe = useSystemProbe();
  const session = useConversationSession();

  const latestConversation = [...session.turns]
    .reverse()
    .find((t) => t.conversation)?.conversation;

  if (systemProbe.booting) {
    return <BootSplash probing={systemProbe.probing} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <TopGearBar
        activeView={activeView}
        probing={systemProbe.probing}
        onNavigate={setActiveView}
        onRefresh={() => void systemProbe.runProbe()}
      />

      <main>
        {activeView === 'home' && (
          <LauncherHome
            connectedCount={systemProbe.connectedCount}
            totalCount={systemProbe.systems.length}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'monitor' && (
          <LiveMonitorView onBack={() => setActiveView('home')} />
        )}

        {activeView === 'roster' && (
          <RosterView onBack={() => setActiveView('home')} />
        )}

        {activeView === 'docs' && (
          <DocsView onBack={() => setActiveView('home')} />
        )}

        {activeView === 'keys' && (
          <ApiKeysView onBack={() => setActiveView('home')} />
        )}

        {activeView === 'coding-agent' && (
          <CodingAgentView
            onBack={() => setActiveView('home')}
            onOpenMcpConfig={() => {
              setConfigTab('mcp');
              setActiveView('config');
            }}
          />
        )}

        {activeView === 'memory' && (
          <MemoryBlueprintView onBack={() => setActiveView('home')} />
        )}

        {activeView === 'roles' && (
          <RolesView
            onBack={() => setActiveView('home')}
            onRolesChanged={() => void session.refreshAssistantMeta()}
          />
        )}

        {activeView === 'agent-profile' && (
          <AgentProfileView
            onBack={() => setActiveView('home')}
            onProfileChanged={() => void session.refreshAssistantMeta()}
          />
        )}

        {activeView === 'webchat' && (
          <section className="mx-auto max-w-7xl px-6 py-8 space-y-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveView('home')}
                aria-label="Back to launcher"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="flex items-center gap-3">
                <WebChatCloudIcon className="h-8 w-8 text-blue-400 shrink-0" />
                <h1 className="text-2xl font-bold tracking-tight text-slate-50">
                  WebChat Companion
                </h1>
              </div>
            </div>

            <ConversationConsole
              profileId={session.profileId}
              autoSwapEnabled={session.autoSwapEnabled}
              permissionMode={session.permissionMode}
              taskRoles={session.taskRoles}
              turns={session.turns}
              sending={session.sending}
              errorText={session.chatError}
              latestEmotion={session.latestEmotion}
              latestPortraitUrl={session.latestPortraitUrl}
              avatarFrame={session.avatarFrame}
              onToggleAutoSwap={session.toggleAutoSwap}
              onTogglePermissionMode={session.togglePermissionMode}
              onProfileChange={session.changeProfile}
              onSendMessage={session.sendMessage}
              onResetSession={session.resetSession}
              onToggleAvatarFrame={() => void session.toggleAvatarFrame()}
            />
          </section>
        )}

        {activeView === 'config' && (
          <ConfiguredSystemsView
            systems={systemProbe.systems}
            probing={systemProbe.probing}
            pollingRunning={systemProbe.pollingRunning}
            gatewayRunning={systemProbe.gatewayRunning}
            gatewayConnected={systemProbe.gatewayConnected}
            probeError={systemProbe.probeError}
            conversationTrace={latestConversation}
            activeProviderId={session.activeProviderId}
            providers={session.providers}
            feedbackStats={session.feedbackStats}
            initialSystemId={configTab}
            onBack={() => setActiveView('home')}
            onRefresh={() => void systemProbe.runProbe()}
            onTogglePolling={systemProbe.toggleTelegramPolling}
            onToggleGateway={systemProbe.toggleDiscordGateway}
            onSyncMcp={systemProbe.syncMcpTools}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            health={systemProbe.health}
            probing={systemProbe.probing}
            probeError={systemProbe.probeError}
            onBack={() => setActiveView('home')}
            onRefresh={() => void systemProbe.runProbe()}
          />
        )}
      </main>
    </div>
  );
}
