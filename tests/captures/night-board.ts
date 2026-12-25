import { capture } from '@flagstone-engine/cli';

/**
 * A new character reads "How the mail runs", misspells a friend's name, and
 * then forms a crew and looks at the night board:
 *   npx flagstone capture tests/captures/night-board.ts
 */
export const nightBoard = capture(async (c) => {
  const mate = await c.bot('wren');
  await c.waitFor(async () => (await c.player.panel('run:help')) !== null, { message: 'the page did not open' });
  await c.wait(800);
  const page = (await c.player.panel('run:help')) ?? '';
  for (const word of ['Bars', 'Bags', 'The horn', 'Your crew']) c.expect(page.includes(word), `the page says nothing of ${word}`);
  await c.shot('help-page', { clip: 'page' });
  await c.admin(`teleport ${c.player.name} 24 11 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '24,11');
  await c.wait(400);
  await c.player.press('KeyE');
  await c.waitFor(async () => (await c.player.panel('run:nightBoard')) !== null, { message: 'the board did not open' });
  c.expect((await c.player.panel('run:help')) === null, 'the page closes when the board opens');
  await c.wait(500);
  const board = (await c.player.panel('run:nightBoard')) ?? '';
  c.expect(board.includes('A Fine Night') && board.includes("Tonight's run") && !board.includes('Practice'), `the board reads: ${board}`);
  await c.shot('night-board', { clip: 'page' });
  await c.player.hold('KeyS', 700);
  await c.waitFor(async () => (await c.player.panel('run:nightBoard')) === null, { message: 'the board stayed open' });
  // The party window's first two stops are its close button and the name field.
  await c.player.press('KeyP');
  for (const key of ['Tab', 'Tab', 'N', 'o', 'b', 'b', 'y', 'Enter']) await c.player.press(key);
  await c.wait(600);
  c.expect((await c.player.panel('run:crewNotice'))?.includes('Nobody called Nobby is about.'), 'the refusal does not show');
  await c.shot('invite-refused', { clip: 'page' });
  // Into wren's crew: past Invite and the close button of the invitations, to Join.
  await mate.intent('parties:invite', { name: c.player.name });
  await c.waitFor(async () => (await c.player.panel('parties:invites')) !== null, { message: 'no invitation showed' });
  for (const key of ['Tab', 'Tab', 'Tab', 'Enter']) await c.player.press(key);
  await c.waitFor(async () => ((await c.player.panel('parties:window')) ?? '').includes('★ wren'), { message: 'not in the crew' });
  await c.admin(`teleport ${c.player.name} 25 11 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '25,11');
  await c.wait(800);
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes('wren leads the crew'), {
    message: 'the board does not say who picks',
  });
  await c.wait(300);
  await c.shot('night-board-crew', { clip: 'page' });
});
