(() => {
  'use strict';

  const svg = document.getElementById('disk');
  const tooltip = document.getElementById('tooltip');
  const undoButton = document.getElementById('undoButton');
  const resetButton = document.getElementById('resetButton');
  const candidateCount = document.getElementById('candidateCount');
  const candidatePreview = document.getElementById('candidatePreview');
  const digitTable = document.getElementById('digitTable');

  const NS = 'http://www.w3.org/2000/svg';
  const CENTER = 380;
  const ROTATION = -108; // 「1」の中心を概ね時計1時方向に置く
  const RINGS = [
    { level: 1, inner: 0, outer: 86, count: 5 },
    { level: 2, inner: 86, outer: 205, count: 25 },
    { level: 3, inner: 205, outer: 365, count: 125 }
  ];

  const allCandidates = [];
  for (let a = 1; a <= 5; a += 1) {
    for (let b = 1; b <= 5; b += 1) {
      for (let c = 1; c <= 5; c += 1) {
        allCandidates.push(`${a}${b}${c}`);
      }
    }
  }

  let remaining = new Set(allCandidates);
  const history = [];
  const segments = [];
  const digitCells = [];

  function polar(radius, angleDeg) {
    const angle = (angleDeg - 90) * Math.PI / 180;
    return {
      x: CENTER + radius * Math.cos(angle),
      y: CENTER + radius * Math.sin(angle)
    };
  }

  function sectorPath(innerRadius, outerRadius, startAngle, endAngle) {
    const outerStart = polar(outerRadius, startAngle);
    const outerEnd = polar(outerRadius, endAngle);
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;

    if (innerRadius === 0) {
      return [
        `M ${CENTER} ${CENTER}`,
        `L ${outerStart.x} ${outerStart.y}`,
        `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
        'Z'
      ].join(' ');
    }

    const innerEnd = polar(innerRadius, endAngle);
    const innerStart = polar(innerRadius, startAngle);
    return [
      `M ${outerStart.x} ${outerStart.y}`,
      `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
      `L ${innerEnd.x} ${innerEnd.y}`,
      `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
      'Z'
    ].join(' ');
  }

  function prefixFromIndex(level, index) {
    let value = index;
    const digits = Array(level).fill(1);
    for (let i = level - 1; i >= 0; i -= 1) {
      digits[i] = (value % 5) + 1;
      value = Math.floor(value / 5);
    }
    return digits.join('');
  }

  function candidatesForPrefix(prefix) {
    return allCandidates.filter(number => number.startsWith(prefix));
  }

  function candidatesForDigit(position, digit) {
    return allCandidates.filter(number => Number(number[position]) === digit);
  }

  function pushHistory() {
    history.push(new Set(remaining));
    if (history.length > 10) history.shift();
    undoButton.disabled = history.length === 0;
  }

  function applyCandidateGroup(group, mode) {
    pushHistory();
    const target = new Set(group);

    if (mode === 'delete') {
      for (const number of target) remaining.delete(number);
    } else {
      remaining = new Set([...remaining].filter(number => target.has(number)));
    }

    renderState();
  }

  function stateForGroup(group) {
    const left = group.reduce((count, number) => count + (remaining.has(number) ? 1 : 0), 0);
    if (left === 0) return 'eliminated';
    if (left === group.length) return 'available';
    return 'partial';
  }

  function bindInteraction(element, group, description) {
    element.addEventListener('click', event => {
      event.preventDefault();
      applyCandidateGroup(group, 'delete');
    });

    element.addEventListener('contextmenu', event => {
      event.preventDefault();
      applyCandidateGroup(group, 'confirm');
    });

    element.addEventListener('pointerenter', event => {
      const left = group.filter(number => remaining.has(number)).length;
      tooltip.textContent = `${description}｜残り ${left}/${group.length}`;
      tooltip.hidden = false;
      moveTooltip(event);
    });
    element.addEventListener('pointermove', moveTooltip);
    element.addEventListener('pointerleave', () => {
      tooltip.hidden = true;
    });
  }

  function moveTooltip(event) {
    tooltip.style.left = `${event.clientX + 14}px`;
    tooltip.style.top = `${event.clientY + 14}px`;
  }

  function buildDisk() {
    svg.replaceChildren();
    segments.length = 0;

    for (const ring of RINGS) {
      const step = 360 / ring.count;
      for (let index = 0; index < ring.count; index += 1) {
        const prefix = prefixFromIndex(ring.level, index);
        const group = candidatesForPrefix(prefix);
        const path = document.createElementNS(NS, 'path');
        const gap = ring.level === 3 ? 0.08 : 0.16;
        const start = ROTATION + index * step + gap;
        const end = ROTATION + (index + 1) * step - gap;

        path.setAttribute('d', sectorPath(ring.inner, ring.outer, start, end));
        path.setAttribute('stroke', ring.level === 1 ? '#347ed7' : ring.level === 2 ? '#e9bb00' : '#8d35c5');
        path.setAttribute('stroke-width', ring.level === 3 ? '1.2' : '1.7');
        path.classList.add('segment');
        path.dataset.prefix = prefix;
        path.dataset.level = String(ring.level);
        path.setAttribute('tabindex', '0');
        path.setAttribute('aria-label', `${prefix}${'X'.repeat(3 - ring.level)}`);

        path.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            applyCandidateGroup(group, event.shiftKey ? 'confirm' : 'delete');
          }
        });

        const label = ring.level === 1
          ? `${prefix}XX`
          : ring.level === 2
            ? `${prefix}X`
            : prefix;
        bindInteraction(path, group, label);
        svg.appendChild(path);
        segments.push({ element: path, group });
      }
    }

    for (const radius of [86, 205, 365]) {
      const circle = document.createElementNS(NS, 'circle');
      circle.setAttribute('cx', CENTER);
      circle.setAttribute('cy', CENTER);
      circle.setAttribute('r', radius);
      circle.classList.add('boundary');
      svg.appendChild(circle);
    }
  }

  function buildDigitTable() {
    digitTable.replaceChildren();
    digitCells.length = 0;

    for (const text of ['百の位', '十の位', '一の位']) {
      const head = document.createElement('div');
      head.className = 'digit-head';
      head.textContent = text;
      digitTable.appendChild(head);
    }

    for (let digit = 1; digit <= 5; digit += 1) {
      for (let position = 0; position < 3; position += 1) {
        const cell = document.createElement('div');
        const group = candidatesForDigit(position, digit);
        cell.className = 'digit-cell';
        cell.textContent = String(digit);
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('tabindex', '0');
        cell.setAttribute('aria-label', `${['百', '十', '一'][position]}の位が${digit}`);

        bindInteraction(cell, group, `${['百', '十', '一'][position]}の位 = ${digit}`);
        cell.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            applyCandidateGroup(group, event.shiftKey ? 'confirm' : 'delete');
          }
        });

        digitTable.appendChild(cell);
        digitCells.push({ element: cell, group });
      }
    }
  }

  function renderState() {
    for (const { element, group } of segments) {
      element.classList.remove('available', 'partial', 'eliminated');
      element.classList.add(stateForGroup(group));
    }

    for (const { element, group } of digitCells) {
      element.classList.remove('available', 'partial', 'eliminated');
      element.classList.add(stateForGroup(group));
    }

    const values = [...remaining].sort();
    candidateCount.textContent = String(values.length);
    if (values.length === 0) {
      candidatePreview.textContent = '候補なし';
    } else if (values.length <= 30) {
      candidatePreview.textContent = values.join('、');
    } else {
      candidatePreview.textContent = `${values.slice(0, 20).join('、')} … 他${values.length - 20}件`;
    }
    undoButton.disabled = history.length === 0;
  }

  undoButton.addEventListener('click', () => {
    const previous = history.pop();
    if (!previous) return;
    remaining = previous;
    renderState();
  });

  resetButton.addEventListener('click', () => {
    if (remaining.size === allCandidates.length) return;
    pushHistory();
    remaining = new Set(allCandidates);
    renderState();
  });

  buildDisk();
  buildDigitTable();
  renderState();
})();
