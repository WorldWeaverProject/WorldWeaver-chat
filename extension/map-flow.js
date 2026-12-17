/* E05-T03 플로차트 지도. map-engine의 노드·간선(저장 ID 기반)을 위→아래 상자와 화살표로 배치하고 SVG로 그린다.
   외부 라이브러리·원격 스크립트·eval 없이 직접 배치한다(MV3 CSP). 한 실행의 턴은 라운드 단위 상자로 묶는다.
   간선 종류: 대안(선택끼리·반복끼리, 굵은 실선) / 연속(턴 순서, 가는 실선) / 이어보기(점선, 다음 선택 표시).
   실패·취소는 '미완결' 상자(붉은 점선 테두리)로만 표시하고 결말로 그리지 않는다. */
'use strict';
const WWFlow = (() => {
  const map = typeof module !== 'undefined' ? require('./map-engine.js') : WWMap;
  const NODE_W = 184, NODE_H = 66, COL_W = 212, ROW_H = 104, PAD = 24, LEGEND_H = 46;
  const STATUS = {complete:'완료', failed:'실패', cancelled:'취소', partial:'일부 완료', 'not-run':'미실행', running:'진행 중'};
  const STYLE = {
    start:{fill:'#173C3A', stroke:'#173C3A', text:'#ffffff'},
    choice:{fill:'#2f5f4c', stroke:'#2f5f4c', text:'#ffffff'},
    run:{fill:'#e4ede7', stroke:'#2f5f4c', text:'#1d2a24'},
    round:{fill:'#ffffff', stroke:'#8ba697', text:'#26332f'},
    event:{fill:'#fbefc9', stroke:'#ac7200', text:'#4a3500'},
    'run-end':{fill:'#f1efe8', stroke:'#8a8f88', text:'#3c423e', dash:'5 3'},
    incomplete:{fill:'#fbe9e4', stroke:'#a94d35', text:'#6d2a19', dash:'5 3'},
    'not-run':{fill:'#fbe9e4', stroke:'#a94d35', text:'#6d2a19', dash:'5 3'}
  };
  const EDGE = {alternative:{stroke:'#2f5f4c', width:2.4}, sequence:{stroke:'#6f7c75', width:1.4}, continuation:{stroke:'#ac7200', width:2, dash:'7 4'}};
  const cut = (text, n) => { const s = String(text ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
  // 한글 기준 한 줄 약 14자. 최대 두 줄, 넘치면 말줄임.
  function wrap(text, per = 14, lines = 2) {
    const s = String(text ?? '').replace(/\s+/g, ' ').trim(), out = [];
    let rest = s;
    while (rest && out.length < lines) {
      if (rest.length <= per) { out.push(rest); rest = ''; break; }
      let at = rest.lastIndexOf(' ', per); if (at < per / 2) at = per;
      out.push(rest.slice(0, at).trim()); rest = rest.slice(at).trim();
    }
    if (rest) out[out.length - 1] = `${out.at(-1).slice(0, per - 1)}…`;
    return out;
  }
  // map-engine 그래프(필터 적용 후)를 라운드 상자로 묶은 트리로 바꾼다.
  function layout(result, filters = {}) {
    const graph = map.filter(map.build(result), filters);
    const byId = new Map(graph.nodes.map(n => [n.id, n]));
    const out = (id, kind) => graph.edges.filter(e => e.from === id && (!kind || e.kind === kind));
    const summaries = result.summaries || [];
    const turnOf = new Map();
    for (const b of result.branches) for (const r of b.batch.runs) for (const t of r.turns) turnOf.set(`${b.choiceId}//${r.id}/${t.id}`, t);
    for (const c of result.continuations || []) for (const r of c.batch.runs) for (const t of r.turns) turnOf.set(`${c.parent.choiceId}/${c.id}/${r.id}/${t.id}`, t);
    const flow = [], links = [], roundOfTurn = new Map();
    const push = n => { flow.push({...n, children:[]}); return flow.at(-1); };
    const link = (from, to, kind, label) => { links.push({from:from.id, to:to.id, kind, label:label || ''}); from.children.push({node:to, kind}); };
    const root = push({id:'root', kind:'start', title:'시작 상황', body:byId.get('root').label, aria:`시작 상황: ${byId.get('root').label}`});
    const choiceIndex = new Map(result.input.choices.map((c, i) => [c.id, String.fromCharCode(65 + i)]));
    // 실행 하나의 연속 사슬(턴→라운드 상자, 사건, 끝)을 만든다. 이어보기는 나중에 라운드 상자에 붙인다.
    const addRun = (runNode, parent, edgeKind, edgeLabel) => {
      const ref = runNode.ref, summary = summaries.find(s => s.runRef.choiceId === ref.choiceId && (s.runRef.continuationId || null) === (ref.continuationId || null) && s.runRef.runId === ref.runId);
      const head = ref.continuationId ? `이어보기 ${ref.continuationId} · ${ref.runId}` : `반복 ${ref.runId}`;
      const runBox = push({id:runNode.id, kind:'run', ref, status:runNode.status, title:head,
        body:`seed ${runNode.seed} · ${STATUS[runNode.status] || runNode.status}${summary ? ` · 요약(확정 아님): ${summary.title}` : ''}`, aria:`${head}, 시드 ${runNode.seed}, ${STATUS[runNode.status] || runNode.status}${summary ? `, 모델 요약 ${summary.title}` : ''}`});
      link(parent, runBox, edgeKind, edgeLabel);
      let prev = runBox, cur = out(runNode.id, 'sequence')[0], round = null;
      while (cur) {
        const n = byId.get(cur.to);
        if (n.kind === 'turn') {
          if (!round || round.round !== n.round) {
            round = push({id:`round:${map.runKey(ref)}/${n.round}`, kind:'round', ref:{...ref, turnId:n.ref.turnId}, round:n.round, turns:[], title:'', body:'', aria:''});
            link(prev, round, 'sequence'); prev = round;
          }
          round.turns.push(turnOf.get(`${ref.choiceId}/${ref.continuationId || ''}/${ref.runId}/${n.ref.turnId}`) || {id:n.ref.turnId, name:'', action:n.label});
          roundOfTurn.set(n.id, round);
        } else if (n.kind === 'event') {
          const ev = push({id:n.id, kind:'event', ref:n.ref, title:'✓ 작성자 승인 사건', body:n.label, aria:`작성자 승인 사건: ${n.label}`});
          link(prev, ev, 'sequence'); prev = ev; round = null;
        } else {
          const reason = n.error ? cut(n.error, 40) : '';
          const end = push({id:n.id, kind:n.kind, ref:n.ref, status:n.status, title:n.kind === 'run-end' ? '지정 라운드 종료' : `미완결 · ${STATUS[n.status] || n.status}`,
            body:n.kind === 'run-end' ? '결말 판정 아님' : (reason || '끝까지 진행되지 않음 · 결말 아님'), aria:`${n.label}${reason ? `: ${reason}` : ''}`});
          link(prev, end, 'sequence'); prev = end;
        }
        cur = out(n.id, 'sequence')[0];
      }
      for (const r of flow.filter(f => f.kind === 'round' && f.id.startsWith(`round:${map.runKey(ref)}/`))) {
        const lead = r.turns.find(t => t.kind !== 'user-choice') || r.turns[0];
        const warn = r.turns.some(t => t.qualityWarnings?.length);
        r.title = `${warn ? '⚠ ' : ''}${r.round}라운드 · 턴 ${r.turns.length}개`;
        r.body = `${lead.name ? `${lead.name}: ` : ''}${lead.say ? `“${lead.say}”` : lead.action}`;
        r.aria = `${r.round}라운드, 턴 ${r.turns.length}개${warn ? ', 반복 경고 있음' : ''}. ${r.turns.map(t => `${t.name}: ${t.action}`).join(' / ')}`;
      }
    };
    for (const choice of result.input.choices) {
      const cn = byId.get(`choice:${choice.id}`); if (!cn) continue;
      const letter = choiceIndex.get(choice.id);
      const box = push({id:cn.id, kind:'choice', ref:{choiceId:choice.id}, status:cn.status, title:`선택 ${letter}`, body:choice.action, aria:`선택 ${letter}: ${choice.action}, ${STATUS[cn.status] || cn.status}`});
      const kids = out(cn.id);
      const runKids = kids.map(e => byId.get(e.to)).filter(n => n.kind === 'run');
      const notRun = kids.map(e => byId.get(e.to)).find(n => n.kind === 'not-run');
      if (!runKids.length && !notRun) continue;
      link(root, box, 'alternative');
      if (notRun) link(box, push({id:notRun.id, kind:'not-run', ref:notRun.ref, title:'미실행', body:`${cut(notRun.label, 30)} · 결말 아님`, aria:`미실행: ${notRun.label}`}), 'sequence');
      for (const rn of runKids) addRun(rn, box, 'alternative');
    }
    // 이어보기: 부모 실행의 마지막 턴이 든 라운드 상자에서 점선으로 갈라진다. 부모가 먼저 생기도록 순서대로 처리한다.
    for (const e of graph.edges.filter(x => x.kind === 'continuation')) {
      const parent = roundOfTurn.get(e.from), rn = byId.get(e.to);
      if (!parent || !rn) continue;
      const c = (result.continuations || []).find(x => x.id === rn.ref.continuationId);
      addRun(rn, parent, 'continuation', cut(c?.choice.action || '', 18));
    }
    // 열 배치: 잎마다 새 열. 시작·선택은 자식 가운데, 나머지는 첫 자식(연속 사슬) 바로 위에 둔다.
    let column = 0;
    const place = (n, depth) => {
      n.depth = depth;
      if (!n.children.length) { n.col = column++; return; }
      for (const c of n.children) place(c.node, depth + 1);
      n.col = (n.kind === 'start' || n.kind === 'choice') ? (n.children[0].node.col + n.children.at(-1).node.col) / 2 : n.children[0].node.col;
    };
    place(root, 0);
    const cols = Math.max(column, 1), depth = Math.max(...flow.map(n => n.depth));
    for (const n of flow) { n.x = PAD + n.col * COL_W + (COL_W - NODE_W) / 2; n.y = PAD + LEGEND_H + n.depth * ROW_H; n.w = NODE_W; n.h = NODE_H; }
    const width = PAD * 2 + cols * COL_W, height = PAD * 2 + LEGEND_H + depth * ROW_H + NODE_H;
    const at = new Map(flow.map(n => [n.id, n]));
    const edges = links.map(l => {
      const a = at.get(l.from), b = at.get(l.to), x1 = a.x + NODE_W / 2, y1 = a.y + NODE_H, x2 = b.x + NODE_W / 2, y2 = b.y, mid = y1 + (y2 - y1) / 2;
      const points = x1 === x2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [x1, mid], [x2, mid], [x2, y2]];
      return {...l, points, labelAt:l.kind === 'continuation' && x1 !== x2 ? [Math.min(x1, x2) + 8, mid - 5] : [x2 + 6, y2 - 8]};
    });
    for (const n of flow) delete n.children;
    return {nodes:flow, edges, width, height, counts:{runs:flow.filter(n => n.kind === 'run').length, rounds:flow.filter(n => n.kind === 'round').length, continuations:edges.filter(e => e.kind === 'continuation').length}};
  }
  // 그리기용 요소 트리. 문자열(SVG 파일)과 DOM(확장 화면) 두 가지로 똑같이 내보낸다.
  function tree(lay, {title = 'WorldWeaver 분기 지도'} = {}) {
    const E = (tag, attrs = {}, children = [], text) => ({tag, attrs, children, text});
    const legendItems = [['start','시작'],['choice','선택'],['run','반복 실행'],['round','라운드(턴 묶음)'],['event','승인 사건'],['run-end','지정 라운드 종료'],['incomplete','미완결']];
    const legend = E('g', {'aria-hidden':'true'}, legendItems.map(([k, label], i) => E('g', {transform:`translate(${PAD + i * 112},${PAD})`}, [
      E('rect', {width:14, height:14, rx:3, fill:STYLE[k].fill, stroke:STYLE[k].stroke, 'stroke-dasharray':STYLE[k].dash || 'none'}),
      E('text', {x:20, y:12, 'font-size':11, fill:'#26332f'}, [], label)])).concat([
      E('g', {transform:`translate(${PAD},${PAD + 22})`}, [
        E('line', {x1:0, y1:6, x2:26, y2:6, stroke:EDGE.alternative.stroke, 'stroke-width':EDGE.alternative.width}), E('text', {x:32, y:10, 'font-size':11, fill:'#26332f'}, [], '대안(선택·반복)'),
        E('line', {x1:140, y1:6, x2:166, y2:6, stroke:EDGE.sequence.stroke, 'stroke-width':EDGE.sequence.width}), E('text', {x:172, y:10, 'font-size':11, fill:'#26332f'}, [], '연속(턴 순서)'),
        E('line', {x1:270, y1:6, x2:296, y2:6, stroke:EDGE.continuation.stroke, 'stroke-width':EDGE.continuation.width, 'stroke-dasharray':EDGE.continuation.dash}), E('text', {x:302, y:10, 'font-size':11, fill:'#26332f'}, [], '이어보기(다음 선택)')])]));
    const marker = k => `url(#ww-arrow-${k})`;
    const defs = E('defs', {}, Object.entries(EDGE).map(([k, s]) => E('marker', {id:`ww-arrow-${k}`, viewBox:'0 0 10 10', refX:9, refY:5, markerWidth:7, markerHeight:7, orient:'auto-start-reverse'}, [E('path', {d:'M0,0 L10,5 L0,10 z', fill:s.stroke})])));
    const edges = E('g', {'aria-hidden':'true'}, lay.edges.flatMap(e => {
      const s = EDGE[e.kind], items = [E('polyline', {points:e.points.map(p => p.join(',')).join(' '), fill:'none', stroke:s.stroke, 'stroke-width':s.width, 'stroke-dasharray':s.dash || 'none', 'marker-end':marker(e.kind), 'data-edge':e.kind})];
      if (e.label) items.push(E('text', {x:e.labelAt[0], y:e.labelAt[1], 'font-size':10.5, fill:s.stroke, 'font-weight':e.kind === 'continuation' ? 700 : 400}, [], e.label));
      return items;
    }));
    const nodes = E('g', {}, lay.nodes.map(n => {
      const s = STYLE[n.kind], body = wrap(n.body);
      return E('g', {transform:`translate(${n.x},${n.y})`, 'data-node':n.id, 'data-kind':n.kind, role:n.kind === 'start' ? 'img' : 'button', tabindex:n.kind === 'start' ? -1 : 0, 'aria-label':n.aria, class:'ww-node'}, [
        E('title', {}, [], n.aria),
        E('rect', {width:n.w, height:n.h, rx:n.kind === 'event' ? 18 : n.kind === 'choice' || n.kind === 'start' ? 12 : 8, fill:s.fill, stroke:s.stroke, 'stroke-width':n.kind === 'round' ? 1.2 : 1.8, 'stroke-dasharray':s.dash || 'none'}),
        E('text', {x:10, y:19, 'font-size':12, 'font-weight':700, fill:s.text}, [], cut(n.title, 22)),
        ...body.map((line, i) => E('text', {x:10, y:37 + i * 16, 'font-size':11.5, fill:s.text}, [], line))]);
    }));
    return E('svg', {xmlns:'http://www.w3.org/2000/svg', width:lay.width, height:lay.height, viewBox:`0 0 ${lay.width} ${lay.height}`, role:'group', 'aria-label':title,
      'font-family':"'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif"},
      [E('title', {}, [], title), E('rect', {width:lay.width, height:lay.height, fill:'#fbfaf6'}), defs, legend, edges, nodes]);
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function toString(node) {
    const attrs = Object.entries(node.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
    const inner = (node.text !== undefined ? esc(node.text) : '') + node.children.map(toString).join('');
    return `<${node.tag}${attrs}>${inner}</${node.tag}>`;
  }
  function toSVG(result, filters, options) { return `<?xml version="1.0" encoding="UTF-8"?>\n${toString(tree(layout(result, filters), options))}\n`; }
  // DOM으로 그린다. createElementNS가 없는 환경(테스트 대역)은 createElement로 대신한다.
  function toDOM(doc, node, onNode) {
    const item = doc.createElementNS ? doc.createElementNS('http://www.w3.org/2000/svg', node.tag) : doc.createElement(node.tag);
    for (const [k, v] of Object.entries(node.attrs)) item.setAttribute(k, String(v));
    if (node.text !== undefined) item.textContent = node.text;
    for (const c of node.children) item.append(toDOM(doc, c, onNode));
    if (node.attrs['data-node'] && onNode) onNode(item, node.attrs['data-node']);
    return item;
  }
  return {layout, tree, toString, toSVG, toDOM, wrap, NODE_W, NODE_H};
})();
if (typeof module !== 'undefined') module.exports = WWFlow;
