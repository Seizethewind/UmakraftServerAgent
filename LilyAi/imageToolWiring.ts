import type {ToolRegistry} from '../Tools/index.ts';
import type {MediaAttachmentService} from './AgentProfile/index.ts';

export function registerImageAttachmentTool(
  tools: ToolRegistry,
  mediaService?: MediaAttachmentService,
): void {
  if (!mediaService || tools.list().some((t) => t.name === 'lily_attach_image')) return;

  tools.register({
    name: 'lily_attach_image',
    accessLevel: 'read',
    source: 'local',
    description:
      'Attach an expressive image to Lily’s current reply using her EmotePool ("emote"), on-demand AI generation anchored to her look ("generate"), or a safe public https:// URL ("url"), with optional structured embed card fields.',
    inputSchema: {
      type: 'object',
      properties: {
        source: {
          type: 'string',
          enum: ['emote', 'generate', 'url'],
          description: 'Image source: "emote" (EmotePool mood), "generate" (AI image), or "url" (safe https:// image URL).',
        },
        emotion: {
          type: 'string',
          enum: ['happy', 'sad', 'neutral', 'curious', 'excited', 'frustrated', 'tired', 'stressed', 'playful', 'surprised'],
          description: 'Target mood for "emote" or "generate" source.',
        },
        emoteId: {type: 'string', description: 'Optional specific EmotePool item ID.'},
        prompt: {type: 'string', description: 'Scene or expression description when source is "generate".'},
        url: {type: 'string', description: 'Public https:// image URL when source is "url".'},
        caption: {type: 'string', description: 'Short friendly caption shown below the attached image.'},
        alt: {type: 'string', description: 'Accessible image alt description.'},
        embedTitle: {type: 'string', description: 'Optional structured embed title for the reply card.'},
        embedDescription: {type: 'string', description: 'Optional structured embed summary text.'},
        embedFields: {
          type: 'array',
          description: 'Optional key/value fields for the structured embed card.',
          items: {
            type: 'object',
            properties: {
              label: {type: 'string'},
              value: {type: 'string'},
              inline: {type: 'boolean'},
            },
            required: ['label', 'value'],
          },
        },
      },
      required: ['source'],
    },
    execute: async (input) => {
      const result = await mediaService.attachImage(input);
      return {
        __lilyAttachment: result.attachment,
        __lilyEmbed: result.embed,
        formattedText: result.summary,
      };
    },
  });
}
