/* A single editable text object. The tutor sees only its selected excerpt. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const note = { id: 'practice', revision: 1, text: 'f(x) = x²(x − 3)\nf′(x) = 2x(x − 3)' };
  const original = note.text;
  const board = $('board');
  const session = LineSelection.createSession({
    read: () => ({ note, line }),
    requestHint: OfflineTutor.requestHint,
  });
  let line = null;
  let editLine = null;
  let turn = null;
  let rows;
  let target;
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  // Preserve all characters in the DOM, including the prime on a derivative.
  function drawText(parent, text, emphasis) {
    parent.replaceChildren();
    const at = emphasis ? text.lastIndexOf(emphasis) : -1;
    if (at < 0) parent.textContent = text;
    else
      parent.append(text.slice(0, at), node('mark', '', emphasis), text.slice(at + emphasis.length));
    if (parent.classList.contains('ink') && LineSelection.equation(text)?.derivative) {
      const first = parent.firstChild;
      const prime = first.textContent.search(/[′'’]/);
      if (prime >= 0 && first.nodeType === Node.TEXT_NODE) {
        const after = first.splitText(prime);
        after.splitText(1);
        after.replaceWith(node('span', 'prime', after.data));
      }
    }
  }

  function drawBoard() {
    const block = document.createDocumentFragment();
    rows = LineSelection.linesOf(note.text);
    target =
      rows.find((r) => LineSelection.equation(r.text)?.derivative) || rows.find((r) => r.text.trim());
    for (const row of rows) {
      if (!row.text.trim()) {
        block.append(node('div', 'blank'));
        continue;
      }
      const equation = LineSelection.equation(row.text);
      const button = node('button', equation ? 'row' : 'row prose');
      button.type = 'button';
      button.dataset.line = row.number;
      button.setAttribute('aria-label', 'Select line ' + row.number + ', ' + row.text);
      button.setAttribute('aria-pressed', 'false');
      button.append(node('span', 'num', row.number), node('span', 'ink', row.text));
      button.addEventListener('click', () => selectLine(row.number));
      block.append(button);
    }
    $('rows').replaceChildren(block);
    const simple = rows.length <= 2 && rows.every((row) => LineSelection.equation(row.text));
    $('sheet').classList.toggle('many', !simple);
    $('task').textContent = simple ? 'Find the derivative' : 'My work';
    $('task').append(underline);
    if (!editLine) board.scrollTop = 0;
  }

  const underline = $('task').querySelector('svg');
  function rowButton(number) {
    return $('rows').querySelector('[data-line="' + number + '"]');
  }

  function updateRows(focus) {
    const highlightLine = turn?.preview.source?.number ?? line;
    for (const el of $('rows').querySelectorAll('.row')) {
      const n = Number(el.dataset.line);
      el.setAttribute('aria-pressed', String(line === n));
      drawText(el.querySelector('.ink'), rows[n - 1].text, n === highlightLine ? focus : undefined);
    }
  }

  function phase(value) {
    const custom = note.text !== original;
    const start = value === 'start';
    $('workspace').dataset.phase = value;
    $('intro').hidden = !start;
    $('origin').hidden = !start || custom;
    $('preview').hidden = start;
    $('nudge').hidden = !start || custom;
    $('reset').hidden = start && !custom;
    $('clear').hidden = start;
    $('ask').hidden = value !== 'review';
    $('ask').disabled = false;
    $('ask-copy').textContent = 'Ask for a hint';
    $('amend').hidden = value !== 'answer';
  }

  function resetSelection(focusLine) {
    session.cancel();
    turn = null;
    line = null;
    const custom = note.text !== original;
    $('intro').querySelector('.question').hidden = custom;
    $('intro').querySelector('blockquote').hidden = custom;
    $('intro').classList.toggle('new-note', custom);
    $('response').hidden = true;
    $('excerpt').replaceChildren();
    $('instruction').textContent = custom
      ? 'Choose an equation to preview what Wren will read.'
      : 'Sheets already labels selected cells. Try it here with a line of math.';
    $('select-text').textContent = 'Select line ' + target.number;
    phase('start');
    updateRows();
    $('announcement').textContent = '';
    if (focusLine) rowButton(focusLine)?.focus({ preventScroll: true });
  }

  function keepInView(el) {
    const bounds = el.getBoundingClientRect();
    if (bounds.bottom > window.innerHeight - 12 || bounds.top < 0) {
      el.scrollIntoView({
        block: 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
  }

  // The preview remains usable if the student scrolls away. Offer a return
  // link only when its line is actually outside the whiteboard.
  function locate(number) {
    const row = rowButton(number);
    const panel = board.getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    if (bounds.top < panel.top || bounds.bottom > panel.bottom) {
      board.scrollTop += bounds.top - panel.top - Math.max(0, (panel.height - bounds.height) / 2);
    }
    keepInView(row);
  }

  function updateLocations() {
    if (!turn) return;
    const panel = board.getBoundingClientRect();
    for (const jump of $('excerpt').querySelectorAll('button')) {
      const row = rowButton(Number(jump.dataset.row));
      const bounds = row.getBoundingClientRect();
      jump.hidden = bounds.bottom >= panel.top && bounds.top <= panel.bottom;
    }
  }
  board.addEventListener('scroll', updateLocations, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(updateLocations).observe(board);
  window.addEventListener('resize', updateLocations);

  function excerpt(item, chosen) {
    const box = node('div', chosen ? 'excerpt chosen' : 'excerpt');
    const label = node(
      'span',
      'label',
      'Line ' + item.number + (chosen ? ' · Selected' : ' · Original function'),
    );
    const jump = node('button', 'locate', 'Show on board');
    jump.hidden = true;
    jump.dataset.row = item.number;
    jump.setAttribute('aria-label', 'Show line ' + item.number + ' on the board');
    jump.onclick = () => {
      locate(item.number);
      rowButton(item.number).focus({ preventScroll: true });
    };
    label.append(jump);
    box.append(label, node('span', 'typed', item.text));
    return box;
  }

  function selectLine(number, moveFocus = false) {
    line = number;
    const prepared = session.prepare();
    turn = prepared;
    const { selected, source } = prepared.preview;
    phase('review');
    updateRows();
    $('preview-title').textContent = 'What Wren will read';
    $('response').hidden = true;
    $('excerpt').replaceChildren();
    if (source) $('excerpt').append(excerpt(source, false));
    $('excerpt').append(excerpt(selected, true));
    if (moveFocus && board.scrollHeight > board.clientHeight) locate(number);
    updateLocations();
    $('announcement').textContent =
      'Line ' +
      line +
      ' selected. ' +
      selected.text +
      (source ? ' With the original function from line ' + source.number + '.' : '');
    if (prepared.issue) {
      respond({
        kind: 'source',
        message:
          prepared.issue === 'ambiguous'
            ? 'I found two possible functions. Keep just the matching one above this line.'
            : 'Place the original function above this derivative so I can check them together.',
      });
    }
    const next = prepared.issue ? $('amend') : $('ask');
    if (moveFocus) next.focus({ preventScroll: true });
    keepInView(next);
  }

  function respond(response) {
    const { kind, message, focus } = response;
    phase('answer');
    $('preview-title').textContent = kind === 'source' ? 'What Wren can read' : 'What Wren read';
    $('response').dataset.kind = kind;
    $('response').hidden = false;
    $('reply-label').textContent =
      {
        hint: 'Hint for line ' + line,
        verified: 'Correct',
        source: 'One more line needed',
        unsupported: 'Check the notation',
      }[kind] || 'Hint';
    drawText($('reply'), message, focus);
    updateRows(focus);
    const editWhole = kind === 'source' || kind === 'unsupported';
    $('amend-copy').textContent = editWhole ? 'Edit note' : 'Edit line ' + line;
    $('amend').onclick = () => openEditor(editWhole ? null : line);
  }

  $('ask').onclick = async () => {
    const pending = turn;
    $('ask').disabled = true;
    $('ask-copy').textContent = 'Checking…';
    const result = await pending.ask();
    if (turn !== pending || !pending.isCurrent()) return;
    if (result.status === 'ready') {
      respond(result.response);
      $('amend').focus({ preventScroll: true });
    } else {
      selectLine(line);
      $('ask-copy').textContent = 'Try again';
    }
    keepInView(result.status === 'ready' ? $('amend') : $('ask'));
  };
  $('select').onclick = $('nudge').onclick = () => selectLine(target.number, true);
  $('clear').onclick = () => resetSelection(line);
  $('reset').onclick = () => {
    editLine = null;
    note.text = original;
    note.revision++;
    drawBoard();
    resetSelection();
    $('select').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  function openEditor(number) {
    editLine = number;
    const field = $('draft');
    const raw = number ? rows[number - 1].text : note.text;
    const prefix = number ? raw.match(/^[^=]*=\s*/)?.[0] || '' : '';
    $('prefix').hidden = !prefix;
    $('prefix').textContent = prefix;
    field.value = raw.slice(prefix.length);
    field.rows = number ? 1 : Math.max(5, Math.min(rows.length + 1, 10));
    $('editor-title').textContent = number ? 'Edit line ' + number : 'Edit note';
    $('help').textContent = number
      ? 'Revise the expression. You can type x^2 for x².'
      : 'Put the function and your derivative on consecutive lines. You can type x^2 for x².';
    $('save').textContent = number ? 'Save line' : 'Save note';
    $('error').hidden = true;
    $('editor').showModal();
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }
  $('edit').onclick = () => openEditor(null);
  $('close-editor').onclick = $('cancel').onclick = () => $('editor').close();
  $('draft').onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing && (editLine || event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      $('editor-form').requestSubmit();
    }
  };
  $('editor-form').onsubmit = (event) => {
    event.preventDefault();
    let draft = $('draft').value;
    function fail(text) {
      $('error').textContent = text;
      $('error').hidden = false;
      $('draft').focus();
    }
    if (!draft.trim()) return fail('Add an equation before saving.');
    if (editLine && LineSelection.linesOf(draft).length !== 1)
      return fail('Use Edit note to add more lines.');
    if (editLine && $('prefix').textContent) {
      if (!draft.includes('=')) draft = $('prefix').textContent + draft;
      else {
        const old = LineSelection.equation(rows[editLine - 1].text);
        const next = LineSelection.equation(draft);
        if (
          !next ||
          next.derivative !== old.derivative ||
          next.name !== old.name ||
          next.variable !== old.variable
        ) {
          return fail('Use Edit note to change the function label.');
        }
      }
    }
    const updated = editLine
      ? note.text.slice(0, rows[editLine - 1].start) + draft + note.text.slice(rows[editLine - 1].end)
      : draft;
    const changed = LineSelection.linesOf(updated);
    if (changed.length > 80 || updated.length > 8000 || changed.some((row) => row.text.length > 300)) {
      return fail('Use up to 80 lines with at most 300 characters each and 8,000 characters overall.');
    }
    $('editor').close();
    if (updated === note.text) return;
    session.cancel();
    note.text = updated;
    note.revision++;
    drawBoard();
    if (editLine) {
      selectLine(editLine, true);
      if (turn.preview.source) $('ask-copy').textContent = 'Check line ' + editLine;
    } else resetSelection();
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('editor').open && line) resetSelection(line);
  });
  drawBoard();
  resetSelection();
})();
