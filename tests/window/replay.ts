// Temporary: how often Windows garbles output after quick resizes.
// @ts-nocheck
const { App, newDirectory } = await import('./app.ts');
const start = Date.now(); let ok = 0, bad = 0, sample = '', err = '';
let n = 0;
const G = '#nav-bar cw-toggle-icon-button:nth-child(1)', O = '#nav-bar cw-toggle-icon-button:nth-child(2)';
while (Date.now() - start < 150_000) {
  // Its own directory, since the open pane is remembered.
  const app = await App.start(process.argv[2]!, [], newDirectory(`${++n}/api`));
  try {
    await app.shellReady();
    const kind = process.argv[3];
    if (kind === 'windows-pty') await app.evaluate("void (terminal.options.windowsPty = { backend: 'conpty', buildNumber: 26100 })");
    if (kind === 'debounce') await app.evaluate("(() => { const t = workspace.active; const fill = t.fill.bind(t); let timer; t.fill = () => { clearTimeout(timer); timer = setTimeout(fill, 100); }; })()");
    const wide = await app.evaluate('terminal.cols');
    await app.click(G); await app.waitFor('narrow', `terminal.cols < ${wide}`);
    await app.waitFor('place', `document.querySelector('.terminal-row .place')?.textContent`);
    await app.click(O); await app.click(O); await app.click(G);
    await app.click('#side-pane header cw-icon-button'); await app.waitFor('wide', `terminal.cols === ${wide}`);
    await app.click(G);
    if (kind === 'pause') await Bun.sleep(500);
    await app.type(`echo ('word1' + '-here')`);
    try { await app.until('word', /^word1-here$/m, 4); ok++; } catch (e) { bad++; sample ||= String(e); }
  } catch (e) { err ||= String(e).slice(0, 300); }
  app.process.kill(); await app.exited;
}
console.log(`RESULT ${process.argv[3]}: ok ${ok}, garbled ${bad} ${err}\n${sample}`); process.exit(0);
