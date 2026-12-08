import type {
  ConversationTraceSnapshot,
  ModelProviderItem,
} from '../types/conversation.ts';

interface DialogueInspectorProps {
  conversationTrace?: ConversationTraceSnapshot;
  activeProviderId: string;
  providers: ModelProviderItem[];
  feedbackStats: {positiveCount: number; negativeCount: number; totalEvaluations: number};
}

function EvalRow({label, passed}: {label: string; passed: boolean}) {
  return (
    <div className="flex items-center justify-between py-1.5 text-xs">
      <span className="text-slate-400">{label}</span>
      <span
        className={`font-medium ${passed ? 'text-emerald-400' : 'text-amber-400'}`}
      >
        {passed ? 'Pass' : 'Review'}
      </span>
    </div>
  );
}

export function DialogueInspector({
  conversationTrace,
  activeProviderId,
  providers,
  feedbackStats,
}: DialogueInspectorProps) {
  const activeProvider = providers.find((p) => p.id === activeProviderId);
  const evalData = conversationTrace?.evaluation;

  return (
    <aside className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-5">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-slate-100">
          Dialogue State &amp; Evaluation
        </h3>
        <p className="text-xs text-slate-400">
          Live conversational tracking and quality diagnostics
        </p>
      </div>

      {conversationTrace ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-800 pt-4 text-xs">
          <div>
            <dt className="text-slate-400">Active Topic</dt>
            <dd className="mt-0.5 font-medium text-slate-100 truncate">
              {conversationTrace.activeTopic ?? 'general'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Phase</dt>
            <dd className="mt-0.5 font-medium capitalize text-slate-100">
              {conversationTrace.phase}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Intent &amp; Emotion</dt>
            <dd className="mt-0.5 font-medium capitalize text-slate-100">
              {conversationTrace.intent} · {conversationTrace.emotion}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Style &amp; Strategy</dt>
            <dd className="mt-0.5 font-medium capitalize text-slate-100">
              {conversationTrace.style} · {conversationTrace.strategyMode}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Speech Act</dt>
            <dd className="mt-0.5 font-mono text-slate-200">
              {conversationTrace.speechAct}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Dialogue Turns</dt>
            <dd className="mt-0.5 font-mono tabular-nums text-slate-100">
              {conversationTrace.turnCount}
            </dd>
          </div>
        </dl>
      ) : (
        <div className="border-t border-slate-800 pt-4 text-xs text-slate-400">
          Send a conversational message in WebChat to inspect live intent, emotion, phase, and style selection.
        </div>
      )}

      {evalData && (
        <div className="border-t border-slate-800 pt-4 space-y-1">
          <p className="text-xs font-semibold text-slate-100 mb-1">
            Six-Point Turn Check
          </p>
          <EvalRow label="Answered actual meaning" passed={evalData.answeredMeaning} />
          <EvalRow label="Preserved topic continuity" passed={evalData.preservedTopic} />
          <EvalRow label="Matched tone & style" passed={evalData.appropriateTone} />
          <EvalRow label="Avoided repetition" passed={evalData.nonRepetitive} />
          <EvalRow label="Useful follow-up" passed={evalData.usefulFollowUp} />
          <EvalRow label="No invented context" passed={evalData.noInventedContext} />
        </div>
      )}

      <div className="border-t border-slate-800 pt-4 space-y-1.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Model Provider</span>
          <span className="font-mono text-slate-100">
            {activeProvider ? activeProvider.id : activeProviderId}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Feedback &amp; Evals</span>
          <span className="font-mono tabular-nums text-slate-300">
            {feedbackStats.positiveCount}+ / {feedbackStats.negativeCount}- ·{' '}
            {feedbackStats.totalEvaluations} evals
          </span>
        </div>
      </div>
    </aside>
  );
}
