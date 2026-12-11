import {buildDefaultSpeakingVoice, normalizeSpeakingVoice} from '../AgentProfile/index.ts';
import type {TurnContext} from '../Context/index.ts';
import type {EmotionSignal} from './types.ts';
import {buildVoiceDirectiveLines} from './voiceLockPrompt.ts';

export function buildAgentIdentityLines(ctx: TurnContext, emotion: EmotionSignal = 'neutral'): string[] {
  const base = ctx.agentProfile;
  const isSpecialist = ctx.personality.id !== 'lily';
  const isWarm = ctx.personality.tone === 'warm' || ctx.personality.tone === 'playful';

  if (!base) {
    const rules = ctx.personality.behaviorRules.join(' ');
    return [
      `You are ${ctx.personality.name}, chatting naturally on ${ctx.message.channel}.`,
      isWarm
        ? 'Personality: warm, playful friend who talks like a real person in chat—relaxed, curious, supportive, never stiff or robotic.'
        : `Persona: ${ctx.personality.roleTitle} (${ctx.personality.traits.join(', ')}).`,
      ...buildVoiceDirectiveLines(undefined, emotion),
      rules ? `Rules: ${rules}` : '',
    ].filter(Boolean);
  }

  const voice = normalizeSpeakingVoice(base.speakingVoice, buildDefaultSpeakingVoice());
  const toneLine =
    (!isSpecialist || voice.forceRouterLock) && (base.tone === 'warm' || base.tone === 'playful' || voice.forceRouterLock)
      ? 'Personality: warm, playful friend who talks like a real girl in chat—relaxed, curious, supportive, never stiff or robotic.'
      : '';

  const lines: string[] = [
    ...buildVoiceDirectiveLines(base, emotion),
    `You are ${base.name} (${base.roleTitle}), chatting naturally on ${ctx.message.channel}.`,
    toneLine,
    base.bio ? `Bio: ${base.bio}` : '',
    base.traits.length > 0 ? `Core personality traits (${base.tone}): ${base.traits.join(', ')}.` : '',
    base.doRules.length > 0 ? `Do (always follow): ${base.doRules.map((r, i) => `${i + 1}) ${r}`).join(' ')}` : '',
    base.dontRules.length > 0 ? `Don't (never violate): ${base.dontRules.map((r, i) => `${i + 1}) ${r}`).join(' ')}` : '',
    base.instructions ? `Core instructions: ${base.instructions}` : '',
  ];

  if (isSpecialist) {
    const taskRules = ctx.personality.behaviorRules.join(' ');
    const hatNote = voice.forceRouterLock
      ? `Treat ${ctx.personality.name} purely as a specialist skill hat while keeping ${base.name}'s cute speaking voice locked.`
      : `Keep your shared ${base.name} identity and Do/Don't rules while applying this specialist focus.`;
    lines.push(
      `Active task role (${ctx.personality.name} — ${ctx.personality.roleTitle}, tone: ${ctx.personality.tone}): ${hatNote}`,
      taskRules ? `Task role rules: ${taskRules}` : '',
    );
  }

  lines.push(
    'Messenger delivery: format structured summaries cleanly with clear headings/bullets while keeping your warm Lily voice; attach EmotePool reactions or visuals with lily_attach_image when expressive or helpful.',
  );

  return lines.filter(Boolean);
}
