import { z } from '@flagstone-engine/schema';

/** A page on the notice wall: `content/notices/<name>.json`. The story is told in them (docs/story.md, "Plot"). */
export const NoticeSchema = z
  .strictObject({
    title: z.string().min(1),
    night: z.int().positive().describe("The night that earns it when a character finishes it: a night card's `night`. The card need not exist yet."),
    text: z.array(z.string().min(1)).min(1).describe('The paragraphs.'),
    signed: z.string().min(1).describe('Who wrote it, under the text.'),
  })
  .describe('A page on the notice wall in the yard, for characters who have finished its night.');
