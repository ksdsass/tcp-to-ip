// ============ TAB SWITCHING ============
const tabs = document.querySelectorAll('.tab');
const views = document.querySelectorAll('.view');

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    views.forEach(v => v.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('view-' + tab.dataset.view).classList.add('active');
  });
});

// ============ HELPERS ============
function logLine(container, html) {
  const div = document.createElement('div');
  div.className = 'entry';
  div.innerHTML = html;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function clearLog(container) {
  container.innerHTML = '';
}

// ============ VIEW 1: PACKET JOURNEY ============
const wirePath = document.getElementById('wire-path');
const packetEl = document.getElementById('packet');
const journeyBtn = document.getElementById('journey-run');
const journeyLog = document.getElementById('journey-log');

const hopStep = document.getElementById('hop-step');
const hopSrc = document.getElementById('hop-src');
const hopDst = document.getElementById('hop-dst');
const hopTtl = document.getElementById('hop-ttl');
const hopProto = document.getElementById('hop-proto');

const pathLength = wirePath.getTotalLength();

// Stages: [progress (0-1), label, ttl, note]
const stages = [
  { t: 0.0,  label: 'Client → Router A',  ttl: 64, note: 'Packet leaves client, TTL set to 64' },
  { t: 0.33, label: 'Router A → Router B', ttl: 63, note: 'Router A decrements TTL, forwards packet' },
  { t: 0.66, label: 'Router B → Server',  ttl: 62, note: 'Router B decrements TTL, forwards packet' },
  { t: 1.0,  label: 'Delivered to Server', ttl: 61, note: 'Server receives packet, TTL = 61' },
];

let journeyAnimId = null;

function setHopInfo(stage) {
  hopStep.textContent = stage.label;
  hopSrc.textContent = '192.168.1.10';
  hopDst.textContent = '203.0.113.50';
  hopTtl.textContent = stage.ttl;
  hopProto.textContent = 'TCP / Port 80';
}

function runJourney() {
  if (journeyAnimId) cancelAnimationFrame(journeyAnimId);
  clearLog(journeyLog);
  journeyBtn.disabled = true;
  packetEl.setAttribute('opacity', '1');

  logLine(journeyLog, `<span class="tag">[INIT]</span> Building TCP segment <span class="num">SEQ=1001</span>, wrapping in IP packet (TTL=64)`);

  const duration = 4200; // ms total
  const start = performance.now();
  let lastStageIdx = -1;

  function frame(now) {
    let progress = (now - start) / duration;
    if (progress > 1) progress = 1;

    const point = wirePath.getPointAtLength(progress * pathLength);
    packetEl.setAttribute('transform', `translate(${point.x}, ${point.y})`);

    // determine current stage
    let stageIdx = 0;
    for (let i = 0; i < stages.length; i++) {
      if (progress >= stages[i].t) stageIdx = i;
    }

    if (stageIdx !== lastStageIdx) {
      lastStageIdx = stageIdx;
      const s = stages[stageIdx];
      setHopInfo(s);
      logLine(journeyLog, `<span class="tag">[HOP]</span> ${s.label} — <span class="num">TTL=${s.ttl}</span> — ${s.note}`);
    }

    if (progress < 1) {
      journeyAnimId = requestAnimationFrame(frame);
    } else {
      logLine(journeyLog, `<span class="tag">[DONE]</span> Server processes packet, sends ACK back to client`);
      setTimeout(() => {
        packetEl.setAttribute('opacity', '0');
        journeyBtn.disabled = false;
      }, 600);
    }
  }

  journeyAnimId = requestAnimationFrame(frame);
}

journeyBtn.addEventListener('click', runJourney);

// ============ VIEW 2: TCP HANDSHAKE ============
const hsTrack = document.getElementById('hs-track');
const handshakeBtn = document.getElementById('handshake-run');
const handshakeLog = document.getElementById('handshake-log');
const clientState = document.getElementById('client-state');
const serverState = document.getElementById('server-state');

const handshakeSteps = [
  {
    dir: 'right', cls: '', label: 'SYN (seq=100)',
    clientState: 'SYN_SENT', serverState: 'LISTEN',
    log: `<span class="tag">[1/5]</span> Client → Server: <span class="num">SYN, seq=100</span>`
  },
  {
    dir: 'left', cls: '', label: 'SYN-ACK (seq=300, ack=101)',
    clientState: 'SYN_SENT', serverState: 'SYN_RCVD',
    log: `<span class="tag">[2/5]</span> Server → Client: <span class="num">SYN-ACK, seq=300, ack=101</span>`
  },
  {
    dir: 'right', cls: '', label: 'ACK (ack=301)',
    clientState: 'ESTABLISHED', serverState: 'ESTABLISHED',
    log: `<span class="tag">[3/5]</span> Client → Server: <span class="num">ACK, ack=301</span> — connection established`
  },
  {
    dir: 'right', cls: '', label: 'DATA: GET /index.html',
    clientState: 'ESTABLISHED', serverState: 'ESTABLISHED',
    log: `<span class="tag">[4/5]</span> Client → Server: <span class="num">HTTP GET /index.html</span>`
  },
  {
    dir: 'left', cls: '', label: 'DATA: 200 OK',
    clientState: 'ESTABLISHED', serverState: 'ESTABLISHED',
    log: `<span class="tag">[5/5]</span> Server → Client: <span class="num">HTTP/1.1 200 OK</span>`
  },
  {
    dir: 'right', cls: 'fin', label: 'FIN (seq=500)',
    clientState: 'FIN_WAIT_1', serverState: 'ESTABLISHED',
    log: `<span class="tag">[6/8]</span> Client → Server: <span class="num">FIN, seq=500</span>`
  },
  {
    dir: 'left', cls: 'fin', label: 'ACK (ack=501)',
    clientState: 'FIN_WAIT_2', serverState: 'CLOSE_WAIT',
    log: `<span class="tag">[7/8]</span> Server → Client: <span class="num">ACK, ack=501</span>`
  },
  {
    dir: 'left', cls: 'fin', label: 'FIN, ACK (seq=900)',
    clientState: 'TIME_WAIT', serverState: 'LAST_ACK',
    log: `<span class="tag">[8/8]</span> Server → Client: <span class="num">FIN, ACK, seq=900</span> — closing`
  },
];

let handshakeRunning = false;

function runHandshake() {
  if (handshakeRunning) return;
  handshakeRunning = true;
  handshakeBtn.disabled = true;

  // clear track segments
  hsTrack.querySelectorAll('.hs-segment').forEach(el => el.remove());
  clearLog(handshakeLog);
  clientState.textContent = 'CLOSED';
  serverState.textContent = 'LISTEN';

  const trackHeight = hsTrack.clientHeight;
  const stepGap = trackHeight / (handshakeSteps.length + 1);

  handshakeSteps.forEach((step, i) => {
    setTimeout(() => {
      const seg = document.createElement('div');
      seg.className = `hs-segment ${step.dir} ${step.cls}`;
      seg.style.top = `${stepGap * (i + 1) - 12}px`;
      seg.style.left = '6px';
      seg.style.right = '6px';
      seg.style.animation = 'segAppear 0.4s ease forwards';

      if (step.dir === 'right') {
        seg.innerHTML = `<span class="seg-label">${step.label}</span><span class="arrow-line"></span>`;
      } else {
        seg.innerHTML = `<span class="arrow-line"></span><span class="seg-label">${step.label}</span>`;
      }

      hsTrack.appendChild(seg);

      clientState.textContent = step.clientState;
      serverState.textContent = step.serverState;
      logLine(handshakeLog, step.log);

      if (i === handshakeSteps.length - 1) {
        setTimeout(() => {
          clientState.textContent = 'CLOSED';
          serverState.textContent = 'CLOSED';
          logLine(handshakeLog, `<span class="tag">[DONE]</span> Connection fully closed on both ends`);
          handshakeRunning = false;
          handshakeBtn.disabled = false;
        }, 700);
      }
    }, i * 750);
  });
}

handshakeBtn.addEventListener('click', runHandshake);

// ============ VIEW 3: ENCAPSULATION ============
const encapBtn = document.getElementById('encap-run');
const decapBtn = document.getElementById('decap-run');
const stackLayers = document.querySelectorAll('.stack-layer');

function getLayerChips(layerEl) {
  return layerEl.querySelectorAll('.header-chip, .payload-chip');
}

function runEncapsulation() {
  encapBtn.disabled = true;
  decapBtn.disabled = true;

  // reset
  stackLayers.forEach(l => {
    l.classList.remove('active');
    getLayerChips(l).forEach(c => c.classList.remove('show'));
  });

  // layers order: app (index0) already visible via data-box, transport(1), network(2), link(3)
  const order = [0, 1, 2, 3];

  order.forEach((idx, i) => {
    setTimeout(() => {
      const layer = stackLayers[idx];
      layer.classList.add('active');
      getLayerChips(layer).forEach((c, ci) => {
        setTimeout(() => c.classList.add('show'), ci * 120);
      });
      setTimeout(() => layer.classList.remove('active'), 700);
      if (i === order.length - 1) {
        setTimeout(() => {
          encapBtn.disabled = false;
          decapBtn.disabled = false;
        }, 900);
      }
    }, i * 900);
  });
}

function runDecapsulation() {
  encapBtn.disabled = true;
  decapBtn.disabled = true;

  // ensure everything is shown first
  stackLayers.forEach(l => getLayerChips(l).forEach(c => c.classList.add('show')));

  const order = [3, 2, 1]; // link -> network -> transport, app data box always stays

  order.forEach((idx, i) => {
    setTimeout(() => {
      const layer = stackLayers[idx];
      layer.classList.add('active');
      const chips = Array.from(getLayerChips(layer));
      // hide header chips (and small chips/trailer) but keep the deepest payload visible until next layer
      chips.forEach((c, ci) => {
        if (c.classList.contains('header-chip')) {
          setTimeout(() => c.classList.remove('show'), ci * 100);
        }
      });
      // also hide the small/payload representations of inner layers within this box
      setTimeout(() => {
        chips.forEach(c => {
          if (c.classList.contains('small') || c.classList.contains('payload-chip')) {
            c.classList.remove('show');
          }
        });
        layer.classList.remove('active');
      }, 500);

      if (i === order.length - 1) {
        setTimeout(() => {
          encapBtn.disabled = false;
          decapBtn.disabled = false;
        }, 700);
      }
    }, i * 900);
  });
}

encapBtn.addEventListener('click', runEncapsulation);
decapBtn.addEventListener('click', runDecapsulation);