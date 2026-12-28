(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const flow = StepFlow,
    math = StepEngine;
  $('size').textContent = flow.trainingSize + ' synthetic';
  const board = $('board-area'),
    paper = $('paper'),
    edit = $('edit-form');
  const lines = Array.from(document.querySelectorAll('[data-pin]'));
  const chips = Array.from(document.querySelectorAll('[data-mode]'));
  const pencils = Array.from(document.querySelectorAll('[data-edit]'));
  const routeNames = { hint: 'Hint', graph: 'Graph', rule: 'Rule', example: 'Example' };
  const defaultRoute = 'Ask for a hint, graph, rule or example.';
  const camera = { x: 0, y: 0, z: 1 };
  const states = new Map();
  let note,
    selected = 'attempt',
    packet,
    analysis,
    format = '',
    editing = null,
    drag = null,
    lastPreview = null;
  const tutor = StepTutor.createTutor({ read: () => ({ note, selected }) });
  const make = (tag, text, cls = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = cls;
    return el;
  };
  const outOfSight = () => {
    const a = board.getBoundingClientRect(),
      b = paper.getBoundingClientRect();
    return b.right < a.left || b.left > a.right || b.bottom < a.top || b.top > a.bottom;
  };
  function move() {
    paper.style.setProperty('--x', camera.x + 'px');
    paper.style.setProperty('--y', camera.y + 'px');
    paper.style.setProperty('--z', String(camera.z));
    board.style.backgroundSize = 20 * camera.z + 'px ' + 20 * camera.z + 'px';
    board.style.backgroundPosition = camera.x + 'px ' + camera.y + 'px';
    $('zoom').textContent = Math.round(camera.z * 100) + '%';
    $('minus').disabled = camera.z <= 0.6;
    $('plus').disabled = camera.z >= 1.8;
    const off = outOfSight() && !editing;
    $('offscreen').hidden = !off;
    $('pan-btn').querySelector('span').textContent = off ? 'Return' : 'Pan away';
    $('pan-btn').setAttribute(
      'aria-label',
      off ? 'Return to the pinned note' : 'Pan away to test the pinned context',
    );
    $('bound-text').textContent = editing
      ? 'Showing the last saved lines'
      : off
        ? 'Still pinned while the note is offscreen'
        : 'Linked to note text, even offscreen';
  }
  function home() {
    Object.assign(camera, { x: 0, y: 0, z: 1 });
    move();
  }
  function zoom(delta) {
    camera.z = Math.max(0.6, Math.min(1.8, Math.round((camera.z + delta) * 10) / 10));
    move();
  }
  $('minus').onclick = () => zoom(-0.2);
  $('plus').onclick = () => zoom(0.2);
  $('zoom').onclick = () => {
    camera.z = 1;
    move();
  };
  $('recenter').onclick = $('bring-back').onclick = home;
  $('pan-btn').onclick = () => {
    if (outOfSight()) return home();
    camera.x = -board.offsetWidth * 1.8;
    camera.y = 0;
    move();
  };
  board.addEventListener('keydown', (e) => {
    if (e.target !== board || editing) return;
    const keys = {
      ArrowLeft: () => (camera.x -= 36),
      ArrowRight: () => (camera.x += 36),
      ArrowUp: () => (camera.y -= 36),
      ArrowDown: () => (camera.y += 36),
      Home: home,
      '+': () => zoom(0.2),
      '-': () => zoom(-0.2),
      '=': () => zoom(0.2),
    };
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault();
      keys[e.key]();
      move();
    }
  });
  board.addEventListener('pointerdown', (e) => {
    if (editing || !e.isPrimary || e.button !== 0 || e.target.closest('button,form,.camera,input'))
      return;
    drag = { id: e.pointerId, x: e.clientX - camera.x, y: e.clientY - camera.y };
    board.setPointerCapture(e.pointerId);
    board.classList.add('dragging');
  });
  board.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    camera.x = e.clientX - drag.x;
    camera.y = e.clientY - drag.y;
    move();
  });
  const release = () => {
    drag = null;
    board.classList.remove('dragging');
  };
  board.addEventListener('lostpointercapture', release);
  board.addEventListener('pointercancel', release);
  function fit() {
    const space = paper.offsetHeight + (editing ? 38 : 118);
    board.style.height = space + 'px';
    move();
  }
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(fit);
    observer.observe(paper);
  }
  window.addEventListener('resize', fit);

  function plot(proof) {
    const { curve, line, point, x, slope } = proof;
    const svgNS = 'http://www.w3.org/2000/svg';
    const tag = (name, attrs) => {
      const node = document.createElementNS(svgNS, name);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      return node;
    };
    const svg = tag('svg', {
      viewBox: '0 0 320 132',
      class: 'plot',
      role: 'img',
      'aria-label':
        'At x = ' +
        x +
        ' the proposed slope of ' +
        slope +
        ' differs from the direction of the original curve.',
    });
    const points = (p) => p.map((pair) => pair.join(',')).join(' ');
    for (let i = 0; i < 5; i++)
      svg.append(
        tag('line', {
          x1: 20,
          y1: 18 + i * 24,
          x2: 300,
          y2: 18 + i * 24,
          stroke: '#e5ebe5',
          'stroke-width': 1,
        }),
      );
    svg.append(
      tag('line', {
        x1: point[0],
        x2: point[0],
        y1: 9,
        y2: 115,
        stroke: '#b8c9bb',
        'stroke-width': 1,
        'stroke-dasharray': '4 4',
      }),
    );
    svg.append(
      tag('polyline', { points: points(curve), fill: 'none', stroke: '#136355', 'stroke-width': 3 }),
    );
    svg.append(
      tag('polyline', {
        points: points(line),
        fill: 'none',
        stroke: '#a45109',
        'stroke-width': 2.5,
        'stroke-dasharray': '6 5',
      }),
    );
    svg.append(
      tag('circle', {
        cx: point[0],
        cy: point[1],
        r: 4.8,
        fill: '#136355',
        stroke: 'white',
        'stroke-width': 1.5,
      }),
    );
    const label = tag('text', {
      x: point[0],
      y: 129,
      'text-anchor': 'middle',
      fill: '#304d46',
      'font-size': 13,
      'font-weight': 600,
      'font-family': 'system-ui,sans-serif',
    });
    label.textContent = 'x = ' + x;
    svg.append(label);
    const legend = make('div', '', 'legend');
    for (const [cls, name] of [
      ['curve', 'Original curve'],
      ['slope', 'Your proposed slope'],
    ]) {
      const node = make('span', name);
      node.prepend(make('i', '', cls));
      legend.append(node);
    }
    return [svg, legend];
  }
  function explain(mode) {
    format = mode;
    const area = $('feedback');
    area.replaceChildren();
    const title = (text, cls = '') => area.append(make('h3', text, cls));
    const paragraph = (text, cls = '') => area.append(make('p', text, cls));
    const retry = analysis.state === 'revisit',
      passed = analysis.state === 'verified';
    $('explore').hidden = !retry;
    $('again').hidden = !retry;
    $('why').hidden = !retry || Boolean(mode);
    $('next').hidden = !passed;
    $('go2').hidden = analysis.state !== 'source';
    $('actions').hidden = !!editing;
    for (const button of chips)
      button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
    if (analysis.state === 'source') {
      title('Original function');
      paragraph(analysis.message);
    } else if (passed) {
      title('Your derivative checks out.', 'success');
      paragraph('Your expression and the derivative simplify to the same polynomial.');
      paragraph('f′(x) = ' + analysis.normalized, 'math');
    } else if (analysis.state === 'unsupported') {
      title('I can’t check this expression.', 'err');
      paragraph(analysis.message);
    } else if (mode === 'hint') {
      title('A hint for line 2');
      paragraph(analysis.hint.replaceAll('(x − 3)', '(x − 3)'));
    } else if (mode === 'graph') {
      if (analysis.proof) {
        const { x, slope } = analysis.proof;
        title('Look at x = ' + x);
        paragraph(
          'Your line predicts a slope of ' +
            slope.replace('-', '−') +
            '. Would the dashed line be tangent to the curve here?',
        );
        area.append(...plot(analysis.proof));
      } else {
        title('The slope difference is hard to plot.');
        paragraph(analysis.hint.replaceAll('(x − 3)', '(x − 3)'));
      }
    } else if (mode === 'rule') {
      const rule = math.rules[analysis.tag];
      title(rule.title);
      paragraph(rule.rule, 'math');
      paragraph(rule.text);
    } else if (mode === 'example') {
      title('Try a related example');
      paragraph(analysis.example.ex, 'math');
      paragraph(analysis.example.worked, 'math');
    } else {
      title('Take another look at line 2.');
      paragraph('The derivative doesn’t match the function. Get a hint or revise the line yourself.');
    }
    $('again').className = mode ? 'primary' : 'secondary';
    $('why').className = 'primary';
  }
  function render(mode = '', recenter = false) {
    tutor.cancel();
    packet = flow.extract(note, selected);
    const active = $('example').value;
    const item = math.DEMOS.find((d) => d.id === active);
    const changed = note.text.split('\n')[0] !== flow.createNote(active).text.split('\n')[0];
    $('example').selectedOptions[0].textContent = changed
      ? 'Edited function ' + ($('example').selectedIndex + 1)
      : item.name;
    analysis = flow.check(packet);
    const all = selected === 'attempt' ? packet : flow.extract(note);
    const status = selected === 'attempt' ? analysis : flow.check(all);
    for (let i = 0; i < lines.length; i++) {
      const row = all.lines[i],
        sel = row.id === selected;
      lines[i].querySelector('.math').textContent = row.text;
      lines[i].setAttribute('aria-label', 'Pin line ' + (i + 1) + ', ' + row.text);
      lines[i].setAttribute('aria-pressed', String(sel));
      lines[i].disabled = !!editing;
      pencils[i].disabled = !!editing;
      $('row' + i).classList.toggle('selected', sel);
    }
    const passed = status.state === 'verified';
    $('ink').classList.toggle('ok', passed);
    $('ink').querySelector('.inkmark').textContent = passed ? '✓' : '≠';
    $('ink-text').textContent = passed ? 'Derivative verified' : 'Check this step';
    $('inlineWhy').hidden = passed;
    $('count').textContent = packet.lines.length + (packet.lines.length === 1 ? ' line' : ' lines');
    $('context').replaceChildren(
      ...packet.lines.map((row, i) => {
        const active = row.role === 'selected';
        const el = make('div', '', active ? 'ctx target' : 'ctx');
        el.append(
          make('span', String(i + 1), 'num'),
          make('span', row.text, 'math'),
          make('span', active ? 'Pinned' : 'Source', 'tag'),
        );
        return el;
      }),
    );
    lastPreview = null;
    $('ask').value = '';
    $('route-note').textContent = defaultRoute;
    explain(mode);
    if (recenter) home();
    fit();
  }
  function pin(i, mode = '') {
    if (editing) return;
    selected = flow.IDS[i];
    render(mode);
  }
  function focusTutor() {
    if (!tour && window.innerWidth <= 800)
      $('feedback').scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  lines.forEach(
    (b, i) =>
      (b.onclick = () => {
        pin(i);
        if (i === 1 && window.innerWidth <= 800)
          $('context').scrollIntoView({ block: 'center', behavior: 'instant' });
      }),
  );
  pencils.forEach((b, i) => (b.onclick = () => beginEdit(i)));
  $('inlineWhy').onclick = () => {
    pin(1, 'hint');
    focusTutor();
  };
  $('why').onclick = () => {
    explain('hint');
    focusTutor();
  };
  $('go2').onclick = () => pin(1);
  $('again').onclick = () => beginEdit(1);
  chips.forEach(
    (b) =>
      (b.onclick = () => {
        explain(b.dataset.mode);
        $('route-note').textContent = defaultRoute;
        focusTutor();
      }),
  );
  $('ask-form').onsubmit = async (e) => {
    e.preventDefault();
    if (!flow.isCurrent(packet, note, selected)) return render();
    const question = $('ask').value.trim();
    if (!question) {
      $('route-note').textContent = 'Enter a question or choose a format above.';
      return;
    }
    const turn = tutor.prepare(question);
    lastPreview = turn.preview;
    const result = await turn.ask();
    if (result.status !== 'revisit') return;
    const route = result.format;
    if (route === 'clarify') {
      $('route-note').textContent = 'I’m not sure which format you meant. Choose a button above.';
      return;
    }
    explain(route);
    $('route-note').textContent =
      'Local classifier chose “' + routeNames[route] + '”. You can switch above.';
    $('ask').value = '';
    focusTutor();
  };
  function beginEdit(i) {
    if (editing) return;
    if (selected !== flow.IDS[i]) pin(i);
    tutor.cancel();
    $('demo').disabled = true;
    editing = packet;
    $('row' + i).after(edit);
    $('row' + i).classList.add('hidden-edit');
    $('paper').classList.add('editing');
    lines.forEach((b) => (b.disabled = true));
    pencils.forEach((b) => (b.disabled = true));
    $('camera').hidden = true;
    $('actions').hidden = true;
    $('explore').hidden = true;
    $('edit-label').textContent = i === 1 ? 'Revise line 2' : 'Change the function';
    $('prefix').textContent = flow.PREFIX[i];
    $('expression').value = math
      .compact(packet.lines[i].text.slice(flow.PREFIX[i].length))
      .replace(/\s/g, '');
    $('edit-error').hidden = true;
    edit.hidden = false;
    home();
    fit();
    if (!tour && window.innerWidth <= 800) edit.scrollIntoView({ block: 'center', behavior: 'instant' });
    if (!tour) {
      $('expression').focus({ preventScroll: true });
      $('expression').select();
    }
  }
  function closeEdit() {
    $('demo').disabled = false;
    editing = null;
    edit.hidden = true;
    $('camera').hidden = false;
    paper.classList.remove('editing');
    $('row0').classList.remove('hidden-edit');
    $('row1').classList.remove('hidden-edit');
  }
  function cancelEdit() {
    closeEdit();
    render(format, true);
    lines[flow.IDS.indexOf(selected)].focus({ preventScroll: true });
  }
  $('cancel').onclick = cancelEdit;
  $('expression').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
    }
  });
  edit.onsubmit = (e) => {
    e.preventDefault();
    if (!editing) return;
    try {
      note = flow.revise(note, editing, $('expression').value);
    } catch (error) {
      $('edit-error').textContent = error.message;
      $('edit-error').hidden = false;
      $('expression').focus();
      fit();
      return;
    }
    closeEdit();
    selected = 'attempt';
    render('', true);
    lines[1].focus({ preventScroll: true });
    focusTutor();
  };
  function load(caseId, reset = false) {
    if (note) states.set($('example').dataset.active, note);
    closeEdit();
    note = (!reset && states.get(caseId)) || flow.createNote(caseId);
    $('example').dataset.active = caseId;
    $('example').value = caseId;
    selected = 'attempt';
    render('', true);
  }
  $('example').onchange = () => load($('example').value);
  $('reset').onclick = () => load($('example').value, true);
  $('next').onclick = () => {
    const k = math.DEMOS.findIndex((d) => d.id === $('example').value);
    load(math.DEMOS[(k + 1) % math.DEMOS.length].id);
    if (window.innerWidth <= 800) board.scrollIntoView({ block: 'center', behavior: 'instant' });
  };
  $('about').onclick = () => {
    // Inspect the actual immutable input. Preparing a draft never calls the provider.
    const draft = analysis.state === 'revisit' && !editing && $('ask').value.trim();
    const preview = draft ? tutor.prepare(draft).preview : lastPreview;
    $('inspect-label').textContent = draft
      ? 'Preview this question'
      : preview
        ? 'Inspect the last question'
        : 'Inspect the selected math';
    $('payload').textContent = JSON.stringify(
      preview || { revision: packet.revision, lines: packet.lines },
      null,
      2,
    );
    $('details').showModal();
  };
  $('close').onclick = () => $('details').close();
  $('details').onclick = (e) => {
    if (e.target === $('details')) {
      const rect = $('details').getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientY < rect.top ||
        e.clientX > rect.right ||
        e.clientY > rect.bottom
      )
        $('details').close();
    }
  };
  /* Run the walkthrough against the same math, tutor, and editing controls.
     Restore the student's example, camera and unsent question when it ends. */
  const frames = [
    [
      'Select a line. The original function comes along with it.',
      4500,
      () => {
        closeEdit();
        note = flow.createNote('product');
        $('example').value = 'product';
        selected = 'attempt';
        render('', true);
      },
    ],
    [
      'Move the note offscreen. Both lines stay pinned for the tutor.',
      3900,
      () => {
        $('pan-btn').click();
      },
    ],
    [
      'Ask for a hint. The student still has to work out the missing term.',
      5300,
      () => {
        $('why').click();
      },
    ],
    [
      'Ask for a graph. The proposed slope is flat where the curve rises.',
      5500,
      () => {
        home();
        $('ask').value = 'Can I see this on a graph?';
        $('ask-form').requestSubmit();
      },
    ],
    [
      'Add the missing term and check the revised step.',
      4100,
      () => {
        beginEdit(1);
        $('expression').value = '2x(x−3) + x²';
      },
    ],
    [
      'The two forms match exactly. The student keeps their own expression.',
      4800,
      () => {
        edit.requestSubmit();
      },
    ],
  ];
  let tour = null;
  function stopTour() {
    if (!tour) return;
    const saved = tour;
    tour = null;
    clearTimeout(saved.timer);
    closeEdit();
    $('tour').hidden = true;
    $('intro').hidden = false;
    $('demo').hidden = false;
    $('reset').disabled = $('about').disabled = false;
    document.querySelector('main').inert = false;
    note = saved.note;
    selected = saved.selected;
    $('example').value = saved.example;
    $('example').dataset.active = saved.example;
    render(saved.format);
    lastPreview = saved.lastPreview;
    Object.assign(camera, saved.camera);
    move();
    $('ask').value = saved.question;
    $('route-note').textContent = saved.tip;
    $('demo').focus({ preventScroll: true });
  }
  function queueFrame() {
    clearTimeout(tour.timer);
    if (!tour.paused) tour.timer = setTimeout(showFrame, frames[tour.i][1]);
  }
  function showFrame() {
    if (!tour) return;
    if (++tour.i >= frames.length) {
      stopTour();
      return;
    }
    const i = tour.i;
    $('tour-caption').textContent = frames[i][0];
    $('tour-index').textContent = i + 1 + ' / ' + frames.length;
    $('tour-next').textContent = i === frames.length - 1 ? 'Finish' : 'Next';
    frames[i][2]();
    queueFrame();
  }
  $('demo').onclick = () => {
    if (tour || editing) return;
    tour = {
      i: -1,
      paused: false,
      timer: null,
      note,
      selected,
      format,
      lastPreview,
      camera: { ...camera },
      example: $('example').value,
      question: $('ask').value,
      tip: $('route-note').textContent,
    };
    $('intro').hidden = $('demo').hidden = true;
    $('tour').hidden = false;
    $('reset').disabled = $('about').disabled = true;
    $('play-state').textContent = 'Pause';
    $('play-state').focus({ preventScroll: true });
    showFrame();
    document.querySelector('main').inert = true;
  };
  $('tour-next').onclick = showFrame;
  $('tour-exit').onclick = stopTour;
  $('play-state').onclick = () => {
    tour.paused = !tour.paused;
    $('play-state').textContent = tour.paused ? 'Play' : 'Pause';
    queueFrame();
  };
  document.addEventListener('keydown', (e) => {
    if (tour && e.key === 'Escape') stopTour();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && tour && !tour.paused) $('play-state').click();
  });
  load('product');
})();
