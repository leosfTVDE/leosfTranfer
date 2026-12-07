/* Trajeto · blog-render.js v4 (v9.43.3)
   Lê o "bloco do Claude" (texto simples) e transforma-o num artigo.
   Usado pelo blog do site (blog.html) e pela pré-visualização do Painel de controlo (galeria.html).

   Formato do bloco:
     TITULO: …            TITULO_EN: …
     CATEGORIA: aeroporto | lisboa | daytrips | fe | cruzeiros
     RESUMO: …            RESUMO_EN: …
     LEITURA: 4           (minutos)
     PRECOS_EM: dezembro de 2026      (opcional)
     SERVICO: transfer | tour | hora
     SLUG: aeroporto-centro            (opcional; feito a partir do título)
     === PT ===
     (texto)
     === EN ===
     (texto)
   Dentro do texto:
     ## Subtítulo
     ### Título do cartão | etiqueta      → cartão de opção (até ao próximo ## ou ###)
     + vantagem   - desvantagem (dentro de um cartão)   - item de lista (fora de um cartão)
     | col | col | col |                  → tabela (a 1.ª linha é o cabeçalho)
     > aviso (dourado)   >> informação (azul)
     !!! linha do cartão final da Trajeto
     FONTES: …
     **negrito**   [texto](https://link)
*/
(function(){
  const CATS = {
    aeroporto: ['Aeroporto', 'Airport'],
    lisboa:    ['Lisboa', 'Lisbon'],
    daytrips:  ['Day trips', 'Day trips'],
    fe:        ['Fé', 'Faith'],
    cruzeiros: ['Cruzeiros', 'Cruises']
  };
  const META = ['TITULO','TITULO_EN','CATEGORIA','RESUMO','RESUMO_EN','LEITURA','PRECOS_EM','PRECOS_EM_EN','SERVICO','SLUG'];

  function esc(t){ return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function inline(t){
    let s = esc(t);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, txt, url) => `<a href="${url.replace(/"/g,'%22')}" target="_blank" rel="noopener nofollow">${txt}</a>`);
    return s;
  }
  function slugify(t){
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'artigo';
  }
  function categoriaValida(c){ c = slugify(c).replace(/-/g, ''); if(c === 'daytrip') c = 'daytrips'; return CATS[c] ? c : ''; }

  // ── lê o bloco do Claude ──
  function parseBloco(txt){
    const meta = {}, erros = [], partes = { pt:[], en:[] };
    let onde = null;
    String(txt || '').replace(/\r/g, '').split('\n').forEach(linha => {
      const l = linha.replace(/\s+$/, '');
      if(/^===\s*PT\s*===$/i.test(l.trim())){ onde = 'pt'; return; }
      if(/^===\s*EN\s*===$/i.test(l.trim())){ onde = 'en'; return; }
      if(!onde){
        const m = l.match(/^([A-Z_]+)\s*:\s*(.*)$/);
        if(m && META.includes(m[1])) meta[m[1].toLowerCase()] = m[2].trim();
        return;
      }
      partes[onde].push(l);
    });
    const r = {
      titulo: meta.titulo || '', titulo_en: meta.titulo_en || '',
      categoria: categoriaValida(meta.categoria || ''), resumo: meta.resumo || '', resumo_en: meta.resumo_en || '',
      leitura: Math.max(1, Math.min(30, parseInt(meta.leitura, 10) || 0)) || 0,
      precos_em: meta.precos_em || '', precos_em_en: meta.precos_em_en || '',
      servico: ['transfer','tour','hora'].includes((meta.servico || '').toLowerCase()) ? meta.servico.toLowerCase() : 'transfer',
      slug: slugify(meta.slug || meta.titulo || ''),
      pt: partes.pt.join('\n').trim(), en: partes.en.join('\n').trim()
    };
    if(!r.titulo) erros.push('Falta TITULO');
    if(!r.categoria) erros.push('CATEGORIA tem de ser: aeroporto, lisboa, daytrips, fe ou cruzeiros');
    if(!r.resumo) erros.push('Falta RESUMO');
    if(!r.pt) erros.push('Falta o texto em português (=== PT ===)');
    if(r.en && !r.titulo_en) erros.push('Há texto em inglês mas falta TITULO_EN');
    if(!r.leitura){ const palavras = (r.pt.match(/\S+/g) || []).length; r.leitura = Math.max(1, Math.round(palavras / 200)); }
    return { artigo: r, erros };
  }
  function contar(md){
    const linhas = String(md || '').split('\n');
    return { secoes: linhas.filter(l => /^##\s/.test(l)).length, cartoes: linhas.filter(l => /^###\s/.test(l)).length, tabelas: linhas.some(l => /^\|/.test(l.trim())) ? 1 : 0, fontes: linhas.some(l => /^FONTES:/i.test(l)) };
  }

  // ── texto → HTML ──
  function md2html(md, lang){
    const L = String(md || '').split('\n'), out = [];
    let par = [], lista = null, cartao = null, tabela = null, cta = [];
    const fecharPar = () => { if(par.length){ (cartao ? cartao.corpo : out).push('<p>' + par.map(inline).join('<br>') + '</p>'); par = []; } };
    const fecharLista = () => { if(lista){ (cartao ? cartao.corpo : out).push('<ul>' + lista.map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>'); lista = null; } };
    const fecharTabela = () => {
      if(!tabela) return;
      const linhas = tabela.filter(r => !r.every(c => /^:?-{2,}:?$/.test(c)));
      if(linhas.length){
        const cab = linhas[0], corpo = linhas.slice(1);
        out.push('<div class="tb-wrap"><table class="tb-tab"><thead><tr>' + cab.map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' +
          corpo.map(r => '<tr>' + r.map((c, i) => (i === 0 ? '<td><b>' + inline(c) + '</b></td>' : '<td>' + inline(c) + '</td>')).join('') + '</tr>').join('') + '</tbody></table></div>');
      }
      tabela = null;
    };
    const fecharCartao = () => { fecharPar(); fecharLista(); if(cartao){ out.push(`<div class="tb-op"><div class="tb-op-t"><span>${inline(cartao.titulo)}</span>${cartao.tag ? `<i>${inline(cartao.tag)}</i>` : ''}</div>${cartao.corpo.join('')}${cartao.pros.length ? '<div class="tb-pp">' + cartao.pros.join('') + '</div>' : ''}</div>`); cartao = null; } };
    const fecharTudo = () => { fecharPar(); fecharLista(); fecharTabela(); };
    L.forEach(raw => {
      const l = raw.trim();
      if(!l){ fecharPar(); fecharLista(); fecharTabela(); return; }
      if(/^\|.*\|$/.test(l)){ fecharPar(); fecharLista(); if(!tabela){ if(cartao) fecharCartao(); tabela = []; } tabela.push(l.slice(1, -1).split('|').map(c => c.trim())); return; }
      fecharTabela();
      let m;
      if((m = l.match(/^##\s+(.+)$/)) && !/^###/.test(l)){ fecharCartao(); fecharTudo(); out.push('<h2>' + inline(m[1]) + '</h2>'); return; }
      if((m = l.match(/^###\s+(.+)$/))){ fecharCartao(); fecharTudo(); const [t, tag] = m[1].split('|').map(x => x.trim()); cartao = { titulo: t, tag: tag || '', corpo: [], pros: [] }; return; }
      if((m = l.match(/^!!!\s*(.+)$/))){ fecharPar(); fecharLista(); cta.push(m[1]); return; }
      if((m = l.match(/^>>\s*(.+)$/))){ fecharCartao(); fecharTudo(); out.push('<div class="tb-al tb-info">' + inline(m[1]) + '</div>'); return; }
      if((m = l.match(/^>\s*(.+)$/))){ fecharCartao(); fecharTudo(); out.push('<div class="tb-al">' + inline(m[1]) + '</div>'); return; }
      if((m = l.match(/^FONTES:\s*(.+)$/i))){ fecharCartao(); fecharTudo(); out.push('<div class="tb-src">' + (lang === 'en' ? 'Sources: ' : 'Fontes: ') + inline(m[1]) + '</div>'); return; }
      if(cartao && (m = l.match(/^([+-])\s+(.+)$/))){ fecharPar(); cartao.pros.push(`<div><span class="${m[1] === '+' ? 'tb-ok' : 'tb-no'}">${m[1] === '+' ? '✓' : '✗'}</span> ${inline(m[2])}</div>`); return; }
      if((m = l.match(/^[-•]\s+(.+)$/))){ fecharPar(); if(!lista) lista = []; lista.push(m[1]); return; }
      fecharLista(); par.push(l);
    });
    fecharCartao(); fecharTudo();
    return { html: out.join('\n'), cta };
  }

  // ── artigo completo ──
  function renderArtigo(a, lang, op){
    op = op || {};
    const en = lang === 'en' && a.en, md = en ? a.en : a.pt, r = md2html(md, en ? 'en' : 'pt');
    const titulo = en ? (a.titulo_en || a.titulo) : a.titulo;
    const cat = CATS[a.categoria] ? CATS[a.categoria][en ? 1 : 0] : '';
    const data = a.data ? new Date(a.data + 'T12:00:00') : null;
    const dataTxt = data ? data.toLocaleDateString(en ? 'en-GB' : 'pt-PT', { day:'numeric', month:'long', year:'numeric' }) : '';
    const precos = en ? (a.precos_em_en || a.precos_em) : a.precos_em;
    const ctaTit = { transfer: en ? 'Transfer with Trajeto' : 'Transfer com a Trajeto', tour: en ? 'Private tour with Trajeto' : 'Tour privado com a Trajeto', hora: en ? 'Driver by the hour' : 'Motorista à hora' }[a.servico] || 'Trajeto Transfer';
    // v3: igual à capa do site — foto grande de ponta a ponta, título por cima no topo, o carro (fundo da foto) fica livre
    const urlCapa = op.capa ? String(op.capa).replace(/'/g, '%27').replace(/"/g, '%22') : '';
    const metaTxt = `Leonardo · Trajeto Transfer · ${en ? 'reading time' : 'leitura de'} ${a.leitura || 3} min${dataTxt ? ' · ' + esc(dataTxt) : ''}`;
    const topo = op.capa
      ? `<div class="tb-hero"><img class="tb-hero-img" src="${urlCapa}" alt=""><div class="tb-hero-tx">${cat ? `<span class="tb-cat">${esc(cat.toUpperCase())}</span>` : ''}<h1>${inline(titulo)}</h1><div class="tb-meta">${metaTxt}</div></div></div>`
      : '';
    const capa = topo;
    return `${capa}<div class="tb-w">
      ${op.capa ? '' : `${cat ? `<span class="tb-cat tb-cat-s">${esc(cat.toUpperCase())}</span>` : ''}<h1>${inline(titulo)}</h1>
      <div class="tb-meta">${metaTxt}</div>`}
      ${precos ? `<div class="tb-al tb-info">💶 <b>${en ? 'Prices checked in ' : 'Preços consultados em '}${esc(precos)}.</b> ${en ? 'Fares change over time and may be slightly higher or lower. Always check before you travel.' : 'Os valores mudam com o tempo e podem estar um pouco acima ou abaixo. Confirme sempre antes de viajar.'}</div>` : ''}
      ${r.html}
      <div class="tb-cta"><h3>${esc(ctaTit)}</h3>${r.cta.length ? '<ul>' + r.cta.map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>' : ''}
        <a class="tb-btn tb-b1" href="${esc(op.cotacaoHref || '/?cotacao=1')}" data-blog-acao="cotacao">${en ? 'Get a free quote' : 'Pedir cotação grátis'}</a>
        ${op.waHref ? `<a class="tb-btn tb-b2" href="${esc(op.waHref)}" target="_blank" rel="noopener" data-blog-acao="whatsapp">${en ? 'Chat on WhatsApp' : 'Falar no WhatsApp'}</a>` : ''}
      </div>
    </div>`;
  }

  const CSS = `
  /* telemóvel: como a capa do site — foto alta de ponta a ponta, título no topo, carro livre */
  .tb-hero{position:relative;height:clamp(520px,150vw,720px);background:#1B2646;overflow:hidden}
  .tb-hero-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 70%;display:block}
  .tb-hero:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(27,38,70,.92) 0%,rgba(27,38,70,.70) 26%,rgba(27,38,70,0) 46%,rgba(27,38,70,0) 86%,#F9F7F3 100%)}
  .tb-hero-tx{position:absolute;left:0;right:0;top:0;z-index:1;padding:22px 20px 0;max-width:900px;margin:0 auto}
  .tb-hero-tx h1{font-family:'TrajetoSerif',Georgia,serif;font-weight:500;color:#fff;font-size:clamp(30px,8.6vw,56px);line-height:1.08;margin:10px 0 10px;text-shadow:0 2px 18px rgba(0,0,0,.35);text-wrap:balance}
  .tb-hero-tx .tb-meta{color:rgba(255,255,255,.85);text-shadow:0 1px 8px rgba(0,0,0,.4);margin:0}
  /* computador/tablet: título à esquerda no azul, foto à direita (ao alto ou deitada, o carro vê-se) */
  @media (min-width:820px){
    .tb-hero{height:min(600px,78vh)}
    .tb-hero-img{left:auto;right:0;width:52%;object-position:50% 74%}
    .tb-hero:after{background:linear-gradient(90deg,#1B2646 0%,#1B2646 46%,rgba(27,38,70,.55) 52%,rgba(27,38,70,0) 64%),linear-gradient(180deg,rgba(27,38,70,0) 88%,#F9F7F3 100%)}
    .tb-hero-tx{top:50%;transform:translateY(-50%);left:max(40px,calc((100% - 1200px)/2 + 40px));right:auto;width:44%;max-width:560px;padding:0;margin:0}
    .tb-hero-tx h1{font-size:clamp(36px,3.6vw,54px);text-shadow:none}
    .tb-hero-tx .tb-meta{text-shadow:none}
  }
  .tb-cat{display:inline-block;background:#C9A774;color:#1B2646;font:700 11px/1 'Helvetica Neue',Arial,sans-serif;border-radius:20px;padding:6px 11px;letter-spacing:.06em}
  .tb-cat-s{margin-bottom:10px}
  .tb-w{padding:22px 18px 18px;max-width:720px;margin:0 auto;color:#2d3550;font-family:'Helvetica Neue',Arial,sans-serif}
  .tb-w h1{font-family:'TrajetoSerif',Georgia,serif;font-size:28px;line-height:1.18;margin:0 0 8px;color:#1B2646;text-wrap:balance}
  .tb-meta{font-size:12.5px;color:#7a7f8c;margin-bottom:16px}
  .tb-w p{font-size:16px;line-height:1.65;margin:0 0 14px}
  .tb-w h2{font-family:'TrajetoSerif',Georgia,serif;font-size:22px;margin:28px 0 10px;color:#1B2646}
  .tb-w ul{padding-left:20px;margin:0 0 14px}.tb-w li{font-size:15.5px;line-height:1.55;margin-bottom:5px}
  .tb-w a{color:#8a6a2f}
  .tb-wrap{overflow-x:auto;margin:6px 0 18px;border-radius:14px;border:1px solid #EFE8DA}
  .tb-tab{border-collapse:collapse;width:100%;background:#fff;font-size:14px;min-width:300px}
  .tb-tab th{background:#1B2646;color:#E8C9A0;text-align:left;font-size:11.5px;letter-spacing:.05em;text-transform:uppercase;padding:9px 12px}
  .tb-tab td{padding:10px 12px;border-top:1px solid #F0EADF;vertical-align:top}
  .tb-tab tr:last-child td{background:#FBF6EC}
  .tb-op{background:#fff;border:1px solid #EFE8DA;border-radius:16px;padding:14px 15px;margin-bottom:12px}
  .tb-op-t{display:flex;justify-content:space-between;gap:10px;font-weight:700;font-size:16.5px;color:#1B2646;margin-bottom:5px}.tb-op-t i{font-style:normal;color:#A9834A;font-size:13.5px;white-space:nowrap}
  .tb-op p{font-size:15px;margin-bottom:8px}.tb-pp{font-size:14.5px;line-height:1.5}.tb-pp div{margin-top:4px}
  .tb-ok{color:#1F7A45;font-weight:700}.tb-no{color:#B23A2E;font-weight:700}
  .tb-al{background:#FDF4E3;border-left:4px solid #C9A774;border-radius:10px;padding:11px 13px;font-size:14.5px;line-height:1.55;margin:6px 0 16px}
  .tb-al.tb-info{background:#EEF2F6;border-left-color:#1B2646}
  .tb-cta{background:#1B2646;color:#fff;border-radius:18px;padding:18px;margin:24px 0 10px}
  .tb-cta h3{font-family:'TrajetoSerif',Georgia,serif;font-size:21px;margin:0 0 8px;color:#E8C9A0}
  .tb-cta li{color:#fff;font-size:15px}
  .tb-btn{display:block;text-align:center;border-radius:14px;padding:14px;font-weight:700;font-size:15.5px;margin-top:9px;text-decoration:none}
  .tb-b1{background:linear-gradient(135deg,#E3CB9B,#C9A774);color:#1B2646!important}.tb-b2{background:#25D366;color:#fff!important}
  .tb-src{font-size:12px;color:#8a8f9c;line-height:1.5;border-top:1px solid #EFE8DA;padding-top:10px;margin-top:18px}
  .tb-src a{color:#8a8f9c}`;
  function injetarCSS(){ if(document.getElementById('tbCss')) return; const s = document.createElement('style'); s.id = 'tbCss'; s.textContent = CSS; document.head.appendChild(s); }

  window.TrajetoBlog = { CATS, parseBloco, md2html, renderArtigo, slugify, contar, injetarCSS, esc };
})();
