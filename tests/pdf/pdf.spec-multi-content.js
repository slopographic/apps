/* Slop PDF select tool: the page's own content in a selection group. A box from the empty page takes the text blocks it
   touches and the pictures wholly inside it; Shift+click and Ctrl+click add one or take it away; the group moves together
   (a drag, the arrow keys) and Delete (or the right-click menu) deletes all of it, one undo step each, and the saved file
   follows; the Select setting picks everything, the page's content only, or only what was added; a drag on a big picture
   behind the text draws a box, a click still selects it.
   Covers: pdf/js/editor/multi-content.js, pdf/js/editor/multi-sel.js, pdf/js/editor/obj-derive.js, pdf/js/editor/para-model.js,
     pdf/js/ui/commands.js, pdf/js/ui/context.js, pdf/js/ui/ctxbars.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, sleep } = SlopTest;
  const doc = () => PT.win.document;
  const C = () => SE.S().multi, z = () => SE.Ed().zoom;
  const objs = () => PT.objects();
  /** Two paragraphs (as SE.paras) and two pictures: A at 260,40 (80 × 40, page space from the top-left), B at 260,220
   * (60 × 40). bg: a picture under it all, over most of the page. */
  async function mixed(bg) {
    const pic = await PT.picture(40, 20, '#22aa44', 'jpeg'), back = bg ? await PT.picture(40, 30, '#eeeeee', 'jpeg') : null;
    return PP.pdf(async (pg, f) => {
      if (back) pg.drawImage(await f.doc.embedJpg(back.bytes), { x: 10, y: 10, width: 400, height: 300 });
      PP.lines(pg, f.hel, ['The quick brown fox jumps over', 'the lazy dog and keeps on', 'running until the end of it.'], 40, 280);
      PP.lines(pg, f.hel, ['A second paragraph sits below', 'after a gap.'], 40, 215);
      const im = await f.doc.embedJpg(pic.bytes);
      pg.drawImage(im, { x: 260, y: 240, width: 80, height: 40 });
      pg.drawImage(im, { x: 260, y: 60, width: 60, height: 40 });
    });
  }
  async function open(name, bg) { const p = await SE.open(await mixed(bg), name); await objs(); return p; }
  const boxes = (list) => list.filter((p) => p.kind === 'image').map((p) => p.box[0] + ',' + p.box[1]).sort();

  describe('Select tool: page content in a group', () => {
    it('a box takes both paragraphs and the picture inside it; a drag moves them together in one undo step', async () => {
      const p0 = await open('mc1.pdf'), f0 = p0.f;
      await SE.drag(SE.at(20, 25), 330 * z(), 105 * z()); // from the empty corner over both paragraphs and picture A
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      expect(C().objs.length).toBe(1);
      expect(SE.Ed().groupSize()).toBe(3);
      expect(doc().querySelectorAll('.sel-box.is-member.is-content').length).toBe(3);
      await SE.drag(SE.at(300, 60), 20 * z(), 10 * z()); // on picture A
      await waitFor(() => PT.E.undoLabel() === 'Move 3 items', { timeout: 20000 });
      const pg = PT.E.state.pages[0];
      expect(pg.f === f0).toBe(false, 'the page shows the rewritten content');
      expect(pg.annots.filter((a) => a.type === 'para').length).toBe(2, 'the moved text is two frames');
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60', '280,230']);
      // the same things stay selected: the frames and the picture where it went
      expect(SE.Ed().groupSize()).toBe(3);
      PT.A.undo();
      expect(PT.E.state.pages[0].f).toBe(f0);
      expect(PT.E.state.pages[0].annots.length).toBe(0);
    }, { timeout: 90000 });

    it('Delete deletes the whole group in one step; the arrow keys move it in one step', async () => {
      await open('mc2.pdf');
      await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      SE.key(doc().body, 'ArrowRight', { shiftKey: true }); SE.key(doc().body, 'ArrowRight', { shiftKey: true });
      await waitFor(() => PT.E.undoLabel() === 'Move 3 items', { timeout: 20000 });
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60', '280,240']);
      PT.A.undo();
      await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      SE.key(doc().body, 'Delete');
      await waitFor(() => PT.E.undoLabel() === 'Delete 3 items', { timeout: 20000 });
      expect(SE.Ed().groupSize()).toBe(0);
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60']);
      expect((await SE.saved()).some((t) => /quick|second/.test(t.str))).toBe(false, 'the text is gone from the file');
    }, { timeout: 90000 });

    it('Shift+click and Ctrl+click add a paragraph or a picture and take it away; a right-click deletes them all', async () => {
      await open('mc3.pdf');
      await SE.tap(SE.at(60, 45));
      await waitFor(() => SE.P().sel && SE.P().sel.blocks, { timeout: 5000 });
      await SE.tap(SE.at(290, 240), { ctrl: true }); // picture B
      await waitFor(() => C().objs.length === 1, { timeout: 5000 });
      expect(SE.P().sel).toBe(null, 'the paragraph joined the group');
      expect(C().blocks.length).toBe(1);
      await SE.tap(SE.at(60, 110), { shift: true }); // the second paragraph
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      await SE.tap(SE.at(290, 240), { ctrl: true }); // B again: out
      await waitFor(() => C().objs.length === 0, { timeout: 5000 });
      expect(SE.Ed().groupSize()).toBe(2);
      await SE.tap(SE.at(290, 240), { shift: true });
      await waitFor(() => C().objs.length === 1, { timeout: 5000 });
      const at = SE.at(290, 240);
      doc().elementFromPoint(at.clientX, at.clientY).dispatchEvent(new PT.win.MouseEvent('contextmenu', Object.assign({ bubbles: true, cancelable: true, button: 2 }, at)));
      const del = await waitFor(() => [...doc().querySelectorAll('.sui-menu .sui-row')].find((r) => /Delete/.test(r.textContent)), { timeout: 3000 });
      del.click();
      await waitFor(() => PT.E.undoLabel() === 'Delete 3 items', { timeout: 20000 });
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,240']);
    }, { timeout: 90000 });

    it('the Select setting: everything, only the page content, or only what was added', async () => {
      await open('mc4.pdf');
      SE.Ed().addAnnot(SE.box('AD', 200, 80), 'Add');
      const btn = doc().getElementById('btnPick');
      try {
        expect(btn.textContent.trim()).toBe('Everything');
        btn.click();
        const row = await waitFor(() => [...doc().querySelectorAll('.sui-menu .sui-row')].find((r) => r.textContent.trim() === 'Added items'), { timeout: 3000 });
        row.click();
        expect(SE.Ed().pickMode()).toBe('added');
        expect(btn.textContent.trim()).toBe('Added items');
        SE.Ed().select(null);
        await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
        await sleep(300);
        expect(SE.S().selectedIds()).toEqual(['AD']);
        expect(C().count()).toBe(0);
        SE.Ed().setPickMode('page');
        SE.Ed().select(null);
        await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
        await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
        expect(SE.S().selectedIds()).toEqual([]);
        expect(C().objs.length).toBe(1);
        // a Shift+click on the annotation does not take it in this setting
        await SE.tap(SE.centre(SE.elOf('AD')), { shift: true });
        expect(SE.S().selectedIds()).toEqual([]);
        SE.Ed().setPickMode('all');
        SE.Ed().select(null);
        await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
        await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
        expect(SE.Ed().groupSize()).toBe(4);
      } finally { SE.Ed().setPickMode('all'); }
    }, { timeout: 90000 });

    it('a drag on a big picture behind the text draws a box; a click on it still selects it', async () => {
      await open('mc5.pdf', true);
      const big = (await objs()).find((o) => o.kind === 'image' && o.box[2] - o.box[0] > 300);
      await SE.drag(SE.at(30, 30), 320 * z(), 100 * z()); // starts on the big picture, not on text
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      expect(C().objs.length).toBe(1, 'picture A');
      expect(C().objs.indexOf(big.id)).toBe(-1, 'the big picture is not wholly inside');
      SE.Ed().select(null);
      await SE.tap(SE.at(30, 300));
      await waitFor(() => SE.S().obj.sel && SE.S().obj.sel.id === big.id, { timeout: 5000 });
      expect(C().count()).toBe(0);
    }, { timeout: 90000 });
  });
})();
