/* ============================================
   06-NEX-MIDIA.JS
   Mídia, áudio, PDF, localização, álbum, viewer, reações
============================================ */

(function () {
  'use strict';

  // ============================================
  // HELPER DE BLOQUEIO DE SILENCIAMENTO
  // ============================================
  // ⚠️ REGRA: Se B foi silenciado por A, B NÃO pode enviar NADA
  //    no chat (áudio, mídia, PDF, localização, álbum, câmera, galeria).
  //    B continua podendo VER tudo (mídias antigas, etc.).
  //
  // Essa função retorna `true` se B está silenciado, mostrando
  // o toast e abortando a ação. Retorna `false` caso contrário
  // (e o envio prossegue normalmente).

  function bloquearSeSilenciadoNex() {
    const conversaAtual = Drops.estado.conversaAtual;
    if (!conversaAtual) return false;

    const silenciado =
      typeof window.checarSeFuiSilenciadoNex === 'function' &&
      window.checarSeFuiSilenciadoNex(conversaAtual);

    if (silenciado) {
      window.mostrarToastNex?.(
        'Você está silenciado por este usuário.',
        'erro'
      );
      return true;
    }

    return false;
  }

  // ============================================
  // CACHE DE CAPAS (para o card de localização)
  // ============================================

  const cacheCapasNex = {};
  const capasEmBuscaNex = new Set();

  async function buscarCapaNex(username) {
    if (!username) return null;

    const chave = String(username).replace(/^@/, '').toLowerCase().trim();
    if (!chave) return null;

    if (cacheCapasNex[chave]) return cacheCapasNex[chave];
    if (capasEmBuscaNex.has(chave)) return null;

    capasEmBuscaNex.add(chave);

    try {
      if (typeof window.buscarPerfilPublicoSupabase === 'function') {
        const perfil = await window.buscarPerfilPublicoSupabase(chave);
        const url = perfil?.capa_url || null;
        cacheCapasNex[chave] = url;
        return url;
      }
    } catch (err) {
      console.warn('Erro ao buscar capa:', err);
    } finally {
      capasEmBuscaNex.delete(chave);
    }

    return null;
  }

  // ============================================
  // MONTAR ANEXOS HTML (leitura — sem bloqueio)
  // ============================================
  // Essa função só RENDERIZA os anexos das mensagens na tela.
  // Não envia nada. Não precisa de bloqueio.

  function montarAnexosHTMLNex(msg, dataExibida, horaExibida) {
    let html = '';

    if (!msg.anexo && (!msg.midias || !msg.midias.length) && !msg.audio) {
      return html;
    }

    if (msg.anexo) {
      // ----- DOCUMENTO PDF -----
      if (msg.anexo.documento && !msg.anexo.perfilId) {
        const pdfUrl = msg.anexo.documento.url;
        const pdfNome = msg.anexo.documento.name || 'Documento PDF';
        const pdfThumb = msg.anexo.documento.thumbnail || '';

        html += `
          <div class="msg-anexo msg-pdf-card">
            <div class="msg-pdf-cover">
              ${
                pdfThumb
                  ? `<img class="msg-pdf-thumb" src="${escapeHTML(pdfThumb)}" alt="Prévia do PDF">`
                  : `<div class="msg-pdf-icon">📄</div>`
              }
              <div class="msg-pdf-filename">
                ${escapeHTML(pdfNome)}
              </div>
              <div class="msg-pdf-subtitle">Arquivo PDF</div>
            </div>

            <button
              type="button"
              class="msg-open-anexo-btn msg-pdf-view-btn"
              onclick="window.abrirPdfNativo('${escapeHTML(pdfUrl)}')">
              Visualizar arquivo
            </button>
          </div>
        `;
      }
            // ----- LOCALIZAÇÃO (CARD ELEGANTE) -----
      if (msg.anexo.localizacao || msg.anexo.type === 'location') {
        const loc = msg.anexo.localizacao || msg.anexo;
        const lat = loc.lat;
        const lng = loc.lng;
        const endereco = loc.address || 'Localização';

        // ⚠️ Pega a capa e o avatar do remetente
        let usernameRemetente = '';
        let nomeRemetente = '';

        if (msg.side === 'right') {
          usernameRemetente = String(Drops.usernameAtual || '').toLowerCase().trim();
          nomeRemetente = 'Eu';
        } else {
          nomeRemetente = msg.nome || 'Usuário';

          const convUsernames = window.__convUsernamesNex || {};
          const conversaAberta = Drops.estado.conversaAtual || '';

          usernameRemetente = String(
            convUsernames[conversaAberta] ||
            convUsernames[nomeRemetente] ||
            nomeRemetente
          ).replace(/^@/, '').toLowerCase().trim();
        }

        let avatarUrl = null;
        if (typeof msg.avatar === 'string' && msg.avatar.startsWith('http')) {
          avatarUrl = msg.avatar;
        }

        const inicialRemetente = String(nomeRemetente || '?').charAt(0).toUpperCase();

        if (lat != null && lng != null) {
          let capaUrl = '';
          if (msg.side === 'right') {
            capaUrl = window.AuthAdapterNex?.lerPerfil()?.capa || '';
          } else {
            capaUrl =
              (window.perfisVisitadosNex?.[usernameRemetente]?.capa) ||
              (cacheCapasNex[usernameRemetente]) ||
              '';
          }

          if (!capaUrl && msg.side !== 'right' && usernameRemetente) {
            buscarCapaNex(usernameRemetente).then((url) => {
              if (!url) return;
              document
                .querySelectorAll(
                  `.msg-location-capa[data-capa-user="${CSS.escape(usernameRemetente)}"]`
                )
                .forEach((el) => {
                  el.style.backgroundImage = `url('${url}')`;
                });
            });
          }

          html += `
            <div class="msg-location-card-elegante">
              <div class="msg-location-capa"
                   data-capa-user="${escapeHTML(usernameRemetente)}"
                   style="background-image: url('${escapeHTML(capaUrl)}')">
                  <div class="msg-location-avatar"
       data-avatar-user="${escapeHTML(usernameRemetente)}"
       data-avatar-fallback="${escapeHTML(inicialRemetente)}">
    ${avatarUrl ? `<img src="${escapeHTML(avatarUrl)}" alt="">` : escapeHTML(inicialRemetente)}
  </div>
</div>
<div class="msg-location-info">
  <div class="msg-location-address">
    ${escapeHTML(endereco)}
  </div>
  <button
    type="button"
    class="msg-location-btn-elegante"
    onclick="abrirMapaLocalizacaoNex(${lat}, ${lng})">
    Ver rota
  </button>
              </div>
            </div>
          `;
        } else {
          // Fallback para quando não tem lat/lng
          html += `
            <div class="msg-location-card-elegante">
              <div class="msg-location-capa" style="background-color: #334155;">
   <div class="msg-location-avatar"
        data-avatar-user="${escapeHTML(usernameRemetente)}"
        data-avatar-fallback="${escapeHTML(inicialRemetente)}">
    ${avatarUrl ? `<img src="${escapeHTML(avatarUrl)}" alt="">` : escapeHTML(inicialRemetente)}
  </div>
              </div>
              <div class="msg-location-info">
                <div class="msg-location-address">
                  ${escapeHTML(endereco)}
                </div>
                <div style="font-size: 12px; color: #94a3b8; text-align: center; padding: 8px;">Localização indisponível</div>
              </div>
            </div>
          `;
        }
      }

      // ----- COMENTÁRIO DO NEARBY -----
      if (msg.anexo.type === 'nearby-comment') {
        const souEu = msg.side === 'right';
        const textoSelo = souEu
          ? 'Você comentou esse Drop'
          : 'Comentário sobre esse Drop';

        const perfilId = escapeHTML(msg.anexo.perfilId || '');
        const perfilNome = escapeHTML(msg.anexo.perfilNome || '');
        const dropIndex = Number(msg.anexo.dropIndex || 0);
        const urlMidia = String(msg.anexo.url || '');

        // ⚠️ Só mostra a imagem se tiver URL válida
        const previaHTML = urlMidia
          ? `
      <div class="msg-anexo-card">
        <img
          class="msg-midia-thumb"
          src="${escapeHTML(urlMidia)}"
          alt="Drop">
      </div>
    `
          : '';

        html += `
    <div class="msg-nearby-comment">
      <div class="msg-nearby-comment-head">
        <span class="msg-nearby-comment-icone">💬</span>
        <span class="msg-nearby-comment-texto">
          ${escapeHTML(textoSelo)}
        </span>
      </div>

      ${previaHTML}

      <button
        type="button"
        class="msg-nearby-comment-btn"
        data-perfil-id="${perfilId}"
        data-perfil-nome="${perfilNome}"
        data-drop-index="${dropIndex}">
        👁️ Ver Drop
      </button>
    </div>
  `;
      }

      // ----- IMAGEM -----
      if (msg.anexo.type === 'imagem' || msg.anexo.type === 'image') {
        const ehDropDePerfil = !!msg.anexo.perfilId;

        if (ehDropDePerfil) {
          html += `
          <div
            class="msg-drop-preview-open"
            data-perfil-id="${escapeHTML(msg.anexo.perfilId || '')}"
            data-perfil-nome="${escapeHTML(msg.anexo.perfilNome || '')}"
            data-drop-index="${Number(msg.anexo.dropIndex || 0)}">

            <div class="msg-drop-preview-head">
              <div class="msg-drop-preview-title">
                Drop postado por ${escapeHTML(msg.anexo.perfilNome || 'Perfil')}
              </div>

              <div class="msg-drop-preview-date">
                ${escapeHTML(dataExibida || '')} • ${escapeHTML(horaExibida || '')}
              </div>
            </div>

            <div class="msg-anexo-card">
              <img
  class="msg-midia-thumb"
  loading="lazy"
  src="${escapeHTML(msg.anexo.url)}"
  alt="Mídia">
            </div>

            <button
              type="button"
              class="msg-drop-profile-btn"
              data-perfil-id="${escapeHTML(msg.anexo.perfilId || '')}"
              data-perfil-nome="${escapeHTML(msg.anexo.perfilNome || '')}">
              👣 Visitar perfil
            </button>
          </div>
        `;
        } else {
          const msgIdSafe = escapeHTML(String(msg._supabaseId || msg.id || ''));
          const urlSafe = escapeHTML(msg.anexo.url);

          html += `
          <div class="msg-anexo-card" data-midia-msg-id="${msgIdSafe}" data-midia-index="0">
            <img
              class="msg-midia-thumb"
              src="${urlSafe}"
              alt="Mídia"
              onclick="window.abrirMidiaComContextoNex('${urlSafe}', 'imagem', '${msgIdSafe}', 0)">
            <div class="msg-midia-badge-slot" data-badge-msg-id="${msgIdSafe}" data-badge-midia-index="0"></div>
          </div>
        `;
        }
      }

      // ----- VÍDEO -----
      if (msg.anexo.type === 'video') {
        const ehDropDePerfil = !!msg.anexo.perfilId;

        if (ehDropDePerfil) {
          html += `
          <div
            class="msg-drop-preview-open"
            data-perfil-id="${escapeHTML(msg.anexo.perfilId || '')}"
            data-perfil-nome="${escapeHTML(msg.anexo.perfilNome || '')}"
            data-drop-index="${Number(msg.anexo.dropIndex || 0)}">

            <div class="msg-drop-preview-head">
              <div class="msg-drop-preview-title">
                Drop postado por ${escapeHTML(msg.anexo.perfilNome || 'Perfil')}
              </div>

              <div class="msg-drop-preview-date">
                ${escapeHTML(dataExibida || '')} • ${escapeHTML(horaExibida || '')}
              </div>
            </div>

            <div class="msg-anexo-card">
              <div class="msg-video-thumb">
                <video
                  src="${escapeHTML(msg.anexo.url)}"
                  muted
                  playsinline>
                </video>

                <div class="play-overlay">▶</div>
              </div>
            </div>

            <button
              type="button"
              class="msg-drop-profile-btn"
              data-perfil-id="${escapeHTML(msg.anexo.perfilId || '')}"
              data-perfil-nome="${escapeHTML(msg.anexo.perfilNome || '')}">
              👣 Visitar perfil
            </button>
          </div>
        `;
        } else {
          const msgIdSafe = escapeHTML(String(msg._supabaseId || msg.id || ''));
          const urlSafe = escapeHTML(msg.anexo.url);

          html += `
          <div class="msg-anexo-card" data-midia-msg-id="${msgIdSafe}" data-midia-index="0">
            <div class="msg-video-thumb">
  <video
    src="${urlSafe}"
    preload="none"
    controls
    playsinline>
  </video>
</div>
            <div class="msg-midia-badge-slot" data-badge-msg-id="${msgIdSafe}" data-badge-midia-index="0"></div>
          </div>
        `;
        }
      }

      // ----- ÁLBUM / MÚLTIPLAS IMAGENS -----
      if (
        msg.anexo.type === 'multi-imagem' ||
        msg.anexo.type === 'album'
      ) {
        const lista = msg.anexo.midias || msg.anexo.urls || [];
        const listaEncoded = encodeURIComponent(JSON.stringify(lista));

        if (lista.length) {
          const totalMidias = lista.length;
          const primeiraMidia = lista[0];
          const urlCapa = typeof primeiraMidia === 'string' ? primeiraMidia : primeiraMidia.url;
          const tipoCapa = typeof primeiraMidia === 'object' && primeiraMidia.type === 'video' ? 'video' : 'imagem';
          const msgIdSafe = escapeHTML(String(msg._supabaseId || msg.id || ''));

          html += `
      <div class="msg-anexo-card msg-album-card" style="position: relative;">
        ${tipoCapa === 'video'
              ? `<video src="${escapeHTML(urlCapa)}" class="msg-midia-thumb" muted playsinline></video>`
              : `<img src="${escapeHTML(urlCapa)}" class="msg-midia-thumb" alt="Capa do álbum">`
            }

        <div class="msg-album-overlay" style="position: absolute; inset: 0; background: linear-gradient(180deg, transparent 40%, rgba(0,0,0,0.7) 100%); pointer-events: none; border-radius: 18px;"></div>
        
        <button
          type="button"
          class="msg-open-anexo-btn btn-fotos-open"
          style="position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%); width: max-content; padding: 8px 16px; border-radius: 999px; background: rgba(255,255,255,0.2); backdrop-filter: blur(8px); border: 1px solid rgba(255,255,255,0.4); color: white; font-size: 14px; font-weight: bold; display: flex; align-items: center; gap: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.3); z-index: 2;"
          data-list="${listaEncoded}">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
            <circle cx="8.5" cy="8.5" r="1.5"></circle>
            <polyline points="21 15 16 10 5 21"></polyline>
          </svg>
          ${totalMidias} fotos
        </button>

        <div class="msg-midia-badge-slot" data-badge-msg-id="${msgIdSafe}" data-badge-midia-index="0" style="z-index: 3;"></div>
      </div>
    `;
        }
      }

      // ----- PDF (formato antigo) -----
      if (
        msg.anexo.type === 'pdf' &&
        !msg.anexo.documento &&
        !msg.anexo.perfilId
      ) {
        html += `
        <div class="msg-anexo msg-pdf-card">
          <div class="msg-pdf-cover">
            <div class="msg-pdf-icon">📄</div>
            <div class="msg-pdf-filename">
              ${escapeHTML(msg.anexo.name || 'Documento PDF')}
            </div>
            <div class="msg-pdf-subtitle">Arquivo PDF</div>
          </div>

          <button
            type="button"
            class="msg-open-anexo-btn msg-pdf-view-btn"
            onclick="window.open('${escapeHTML(msg.anexo.url)}','_blank')">
            Visualizar arquivo
          </button>
        </div>
      `;
      }

      // ----- ÁUDIO (formato antigo) -----
      if (msg.anexo.type === 'audio') {
        html += `
        <div class="msg-anexo msg-audio-only">
          <audio controls src="${escapeHTML(msg.anexo.url)}"></audio>
        </div>
      `;
      }
    }

    // ============================================
    // MÚLTIPLAS MÍDIAS (msg.midias)
    // ============================================

    if (Array.isArray(msg.midias) && msg.midias.length) {
      const listaMidias = encodeURIComponent(JSON.stringify(msg.midias));

      const qtdMidias = msg.midias.length;
      const classeGrade =
        qtdMidias >= 4
          ? 'msg-midias-grid-4'
          : qtdMidias === 3
            ? 'msg-midias-grid-3'
            : qtdMidias === 2
              ? 'msg-midias-grid-2'
              : 'msg-midias-grid-1';

      html += `
      <div class="msg-midias-grid ${classeGrade}">
        ${msg.midias
          .slice(0, 4)
          .map((midia, index) => {
            return `
              <div
                class="msg-grid-item msg-grid-item-${index + 1}"
                ${qtdMidias === 1 ? `onclick="abrirMidiaChatNex('${midia.url}','${midia.type}')" ` : ''}>

                ${
              midia.type === 'video'
                ? `
                      <video
                        src="${midia.url}"
                        muted
                        playsinline>
                      </video>
                      <div class="play-overlay">▶</div>
                    `
                : `<img src="${midia.url}">`
            }
              </div>
            `;
          })
          .join('')}
      </div>

      ${qtdMidias > 1
          ? `
        <button
          class="msg-open-anexo-btn btn-fotos-open"
          type="button"
          data-list="${listaMidias}">
          🖼️ Ver mídias
        </button>
      `
          : ''
        }
    `;
    }

    // ============================================
    // ÁUDIO (msg.audio)
    // ============================================

    if (msg.audio) {
      html += `
      <div class="audio-msg">
        <div class="audio-top">
          <div class="audio-bar">
            <div class="audio-progress"></div>
          </div>

          <span class="audio-time">00:00</span>
        </div>

        <button
          class="audio-open-btn"
          type="button"
          onclick="toggleAudioNex(this)">
          ▶ Ouvir áudio
        </button>

        <audio
          preload="metadata"
          src="${escapeHTML(msg.audio)}"
          hidden>
        </audio>
      </div>
    `;
    }

    return html;
  }
  // ============================================
// ESTADO DOS PREVIEWS
// ============================================

let previewMidiaNex = null;
let previewMidiasNex = [];
let modoExcluirMidiasNex = false;
let documentoPreviewNex = null;
let localizacaoPreviaNex = null;

// ============================================
// PREVIEW DE MÍDIA ÚNICA (câmera/galeria)
// ============================================

function mostrarPreviaMidiaNex(midia) {
  previewMidiaNex = midia;

  const inline = document.getElementById('previewMidiasNex');
  if (!inline) return;

  inline.innerHTML = `
  <div class="midia-preview-card">
    <div
      class="midia-preview-click"
      onclick="abrirPreviewMidiaNex()">

      ${
    midia.type === 'video'
      ? `
          <video src="${midia.url}" muted playsinline></video>
          <div class="midia-preview-play">▶</div>
        `
      : `<img src="${midia.url}">`
  }
    </div>

    <div class="midia-preview-actions">
      <button
        type="button"
        class="midia-remove-btn"
        onclick="limparPreviaMidiaNex()">
        ✕
      </button>
    </div>
  </div>
`;

  inline.style.display = 'block';
  inline.classList.add('ativo');

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }

  const micBtn = document.getElementById('micBtn');
  if (micBtn) micBtn.style.display = 'none';
}

function limparPreviaMidiaNex() {
  previewMidiasNex = [];
  modoExcluirMidiasNex = false;
  previewMidiaNex = null;

  const inlineMidias = document.getElementById('previewMidiasNex');
  if (inlineMidias) {
    inlineMidias.innerHTML = '';
    inlineMidias.style.display = 'none';
    inlineMidias.classList.remove('ativo');
  }

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }

  const micBtn = document.getElementById('micBtn');
  if (micBtn) micBtn.style.display = 'flex';
}

function abrirPreviewMidiaNex() {
  if (!previewMidiaNex) return;

  const viewer = document.createElement('div');
  viewer.className = 'nex-midia-viewer';

  viewer.innerHTML = `
  <button class="viewer-close">✕</button>
  ${
    previewMidiaNex.type === 'video'
      ? `<video src="${previewMidiaNex.url}" controls autoplay playsinline></video>`
      : `<img src="${previewMidiaNex.url}">`
  }
`;

  document.body.appendChild(viewer);

  viewer.querySelector('.viewer-close').onclick = () => {
    viewer.remove();
  };
}

// ============================================
// PREVIEW DE MÚLTIPLAS MÍDIAS
// ============================================

function mostrarPreviewMidiasNex() {
  const inline = document.getElementById('previewMidiasNex');
  if (!inline) return;

  inline.innerHTML = `
  <div class="midias-preview-wrap">
    <div class="midias-preview-grid">
      ${previewMidiasNex
      .map(
        (midia, index) => `
        <div
          class="midia-item-preview"
          onclick="abrirMidiaPreviewNex(${index})">

          <div class="midia-click-preview">
            ${midia.type === 'video'
          ? `
                <video src="${midia.url}" muted playsinline></video>
                <div class="play-overlay">▶</div>
              `
          : `<img src="${midia.url}" alt="">`
        }
          </div>

          ${modoExcluirMidiasNex
          ? `
            <button
              class="midia-remove-x"
              onclick="event.stopPropagation(); removerMidiaPreviewNex(${index})">
              ✕
            </button>
          `
          : ''
        }
        </div>
      `
      )
      .join('')}
    </div>

    <button
      class="midias-delete-btn"
      onclick="toggleExcluirMidiasNex()">
      🗑️
    </button>
  </div>
`;

  inline.style.display = 'block';
  inline.classList.add('ativo');

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }
}

function toggleExcluirMidiasNex() {
  modoExcluirMidiasNex = !modoExcluirMidiasNex;
  mostrarPreviewMidiasNex();
}

function removerMidiaPreviewNex(index) {
  previewMidiasNex.splice(index, 1);

  if (!previewMidiasNex.length) {
    const inline = document.getElementById('previewMidiasNex');

    if (inline) {
      inline.innerHTML = '';
      inline.style.display = 'none';
      inline.classList.remove('ativo');
    }

    modoExcluirMidiasNex = false;

    if (typeof window.atualizarPreviewStackNex === 'function') {
      window.atualizarPreviewStackNex();
    }

    return;
  }

  mostrarPreviewMidiasNex();
}

function abrirMidiaPreviewNex(index) {
  if (!Array.isArray(previewMidiasNex) || !previewMidiasNex.length) return;

  if (typeof window.abrirVisualizadorMidiasNex === 'function') {
    window.abrirVisualizadorMidiasNex(previewMidiasNex, index, false);
  }
}
  // ============================================
// PREVIEW DE DOCUMENTO PDF
// ============================================

async function gerarMiniaturaPdfNex(file) {
  try {
    if (!window.pdfjsLib) return '';

    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1.2 });

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({
      canvasContext: context,
      viewport
    }).promise;

    return canvas.toDataURL('image/jpeg', 0.85);
  } catch (err) {
    console.error('Erro ao gerar miniatura PDF:', err);
    return '';
  }
}

function mostrarPreviaDocumentoNex(doc) {
  const inline = document.getElementById('previewMidiasNex');
  if (!inline || !doc) return;

  inline.innerHTML = `
  <div class="doc-preview-card-nex">
    ${doc.thumbnail
      ? `<img class="doc-preview-thumb-nex" src="${doc.thumbnail}" alt="Prévia do PDF">`
      : `<div class="doc-preview-icon-nex">📄</div>`
    }

    <div class="doc-preview-info-nex">
      <div class="doc-preview-name-nex">
        ${String(doc.name || 'Documento PDF')}
      </div>

      <div class="doc-preview-meta-nex">
        ${formatarTamanhoArquivoNex(doc.size || 0)}
      </div>
    </div>

    <div class="doc-preview-actions-nex">
      <button
        type="button"
        class="doc-preview-cancel-nex"
        onclick="limparPreviaDocumentoNex()">
        ✕
      </button>
    </div>
  </div>
`;

  inline.style.display = 'block';
  inline.classList.add('ativo');

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }

  const micBtn = document.getElementById('micBtn');
  if (micBtn) micBtn.style.display = 'flex';
}

function limparPreviaDocumentoNex() {
  documentoPreviewNex = null;

  const inline = document.getElementById('previewMidiasNex');
  if (inline) {
    inline.innerHTML = '';
    inline.style.display = 'none';
    inline.classList.remove('ativo');
  }

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }

  const micBtn = document.getElementById('micBtn');
  if (micBtn) micBtn.style.display = 'flex';
}

// ============================================
// PREVIEW DE LOCALIZAÇÃO
// ============================================

function mostrarPreviaLocalizacaoNex() {
  const inline = document.getElementById('previewLocalizacaoNex');
  if (!inline || !localizacaoPreviaNex) return;

  const statusTexto = localizacaoPreviaNex.carregando
    ? '⏳ Carregando endereço...'
    : '✅ Localização pronta';

  inline.innerHTML = `
  <div class="preview-localizacao-card">
    <button
      type="button"
      class="preview-localizacao-remove"
      onclick="limparPreviaLocalizacaoNex()">
      ✕
    </button>

    <div class="preview-localizacao-header">
      <div class="preview-localizacao-icon">📍</div>

      <div class="preview-localizacao-header-text">
        <div class="preview-localizacao-title">Localização</div>
        <div class="preview-localizacao-status">${statusTexto}</div>
      </div>
    </div>

    <div class="preview-localizacao-address">
      ${escapeHTML(localizacaoPreviaNex.address || 'Sem endereço')}
    </div>
  </div>
`;

  inline.style.display = 'block';
  inline.classList.add('ativo');

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }
}

// ⚠️ BLOQUEIO: captura a localização pra enviar
async function capturarLocalizacaoFixaNex() {
  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) return;

  const menu = document.getElementById('menuAnexoNex');
  if (menu) menu.style.display = 'none';

  if (!navigator.geolocation) {
    window.mostrarToastNex?.('Seu aparelho não suporta localização.', 'erro');
    return;
  }

  localizacaoPreviaNex = {
    lat: null,
    lng: null,
    address: 'Carregando endereço...',
    carregando: true
  };

  mostrarPreviaLocalizacaoNex();

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;

      localizacaoPreviaNex = {
        lat,
        lng,
        address: 'Carregando endereço...',
        carregando: true
      };

      mostrarPreviaLocalizacaoNex();

      let endereco = 'Localização indisponível';

      try {
        const url =
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=pt-BR`;

        const res = await fetch(url);
        const data = await res.json();

        if (data?.display_name) {
          endereco = data.display_name;
        } else {
          endereco = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        }
      } catch (e) {
        endereco = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
      }

      localizacaoPreviaNex = {
        lat,
        lng,
        address: endereco,
        carregando: false
      };

      mostrarPreviaLocalizacaoNex();
    },
    () => {
      window.mostrarToastNex?.(
        'Não foi possível obter sua localização.',
        'erro'
      );

      limparPreviaLocalizacaoNex();
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    }
  );
}

function limparPreviaLocalizacaoNex() {
  localizacaoPreviaNex = null;

  const inline = document.getElementById('previewLocalizacaoNex');
  if (inline) {
    inline.innerHTML = '';
    inline.style.display = 'none';
    inline.classList.remove('ativo');
  }

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }
}

function abrirMapaLocalizacaoNex(lat, lng) {
  if (lat == null || lng == null) return;

  const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
  window.open(url, '_blank');
}
  // ============================================
// ÁUDIO — ESTADO
// ============================================

let gravandoAudioNex = false;
let mediaRecorderNex = null;
let audioChunksNex = [];
let audioBlobNex = null;
let audioUrlNex = '';
let audioStreamNex = null;
let tempoGravacaoNex = 0;
let timerGravacaoNex = null;

// ============================================
// UI DE GRAVAÇÃO DE ÁUDIO
// ============================================

function atualizarUIGravacaoNex() {
  const micBtn = document.getElementById('micBtn');
  const recorder = document.getElementById('audioRecorderNex');
  const tempoEl = document.getElementById('audioTempoNex');
  const progressEl = document.getElementById('audioProgressNex');

  if (recorder) {
    recorder.style.display = gravandoAudioNex ? 'flex' : 'none';
  }

  if (micBtn) {
    micBtn.style.background = gravandoAudioNex ? '#ef4444' : '#2563eb';
    micBtn.style.color = '#fff';
  }

  if (tempoEl) {
    tempoEl.innerText = `${formatarTempoAudioNex(tempoGravacaoNex)} / ${formatarTempoAudioNex(Drops.LIMITES.AUDIO)}`;
  }

  if (progressEl) {
    const pct = Math.min(
      100,
      (tempoGravacaoNex / Drops.LIMITES.AUDIO) * 100
    );
    progressEl.style.width = `${pct}%`;
  }
}

function limparPreviaAudioNex() {
  const inline = document.getElementById('audioInlineNex');
  if (inline) {
    inline.innerHTML = '';
    inline.style.display = 'none';
    inline.classList.remove('ativo');
  }

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }

  const micBtn = document.getElementById('micBtn');
  if (micBtn) {
    micBtn.style.display = 'flex';
    micBtn.classList.remove('mic-recording');
  }

  audioChunksNex = [];
  audioBlobNex = null;
  audioUrlNex = '';
  window.previewAudioAtivoNex = null;

  tempoGravacaoNex = 0;
  atualizarUIGravacaoNex();
}

function mostrarPreviaAudioNex(url) {
  const inline = document.getElementById('audioInlineNex');
  if (!inline) return;

  inline.innerHTML = `
  <div class="audio-preview-card">
    <button type="button" class="audio-preview-play" id="audioPreviewPlayNex">▶</button>

    <div class="audio-preview-main">
      <div class="audio-preview-bar">
        <div class="audio-preview-fill" id="audioPreviewProgressNex"></div>
      </div>

      <div class="audio-preview-time" id="audioPreviewTimeNex">00:00 / 00:00</div>
    </div>

    <button type="button" class="audio-preview-cancel" id="audioDiscardNex">✕</button>

    <audio id="audioPreviewPlayerNex" preload="metadata" src="${url}" hidden></audio>
  </div>
`;

  inline.style.display = 'block';
  inline.classList.add('ativo');

  if (typeof window.atualizarPreviewStackNex === 'function') {
    window.atualizarPreviewStackNex();
  }

  const micBtn = document.getElementById('micBtn');
  if (micBtn) micBtn.style.display = 'none';

  const player = document.getElementById('audioPreviewPlayerNex');
  const playBtn = document.getElementById('audioPreviewPlayNex');
  const progress = document.getElementById('audioPreviewProgressNex');
  const tempo = document.getElementById('audioPreviewTimeNex');
  const discardBtn = document.getElementById('audioDiscardNex');

  if (!player || !playBtn || !progress || !tempo || !discardBtn) return;

  const atualizarTempo = () => {
    const atual = formatarTempoAudioNex(Math.floor(player.currentTime || 0));
    const total = formatarTempoAudioNex(Math.floor(player.duration || 0));
    tempo.innerText = `${atual} / ${total}`;
  };

  player.onloadedmetadata = atualizarTempo;

  player.ontimeupdate = () => {
    if (player.duration) {
      const pct = (player.currentTime / player.duration) * 100;
      progress.style.width = `${pct}%`;
      atualizarTempo();
    }
  };

  player.onended = () => {
    progress.style.width = '0%';
    playBtn.innerText = '▶';
    atualizarTempo();
  };

  playBtn.onclick = () => {
    if (player.paused) {
      player.play();
      playBtn.innerText = '⏸';
    } else {
      player.pause();
      playBtn.innerText = '▶';
    }
  };

  discardBtn.onclick = limparPreviaAudioNex;

  window.previewAudioAtivoNex = url;
}

// ============================================
// GRAVAR ÁUDIO
// ============================================

// ⚠️ BLOQUEIO: se fui silenciado por A, NÃO posso nem começar a gravar
async function iniciarGravacaoAudioNex() {
  if (gravandoAudioNex) return;

  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) return;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert('Seu aparelho não suporta gravação de áudio.');
    return;
  }

  limparPreviaAudioNex();

  const micBtn = document.getElementById('micBtn');
  if (micBtn) {
    micBtn.style.display = 'flex';
    micBtn.classList.add('mic-recording');
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioStreamNex = stream;

    const tipos = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/ogg'
    ];

    const mimeType = tipos.find(
      (tipo) =>
        typeof MediaRecorder !== 'undefined' &&
        MediaRecorder.isTypeSupported &&
        MediaRecorder.isTypeSupported(tipo)
    );

    mediaRecorderNex = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    audioChunksNex = [];
    tempoGravacaoNex = 0;
    gravandoAudioNex = true;
    atualizarUIGravacaoNex();

    // ⚠️ FEEDBACK: SÓ VIBRA ao começar a gravar (nunca som)
    if (typeof window.feedbackNex?.gravandoInicio === 'function') {
      window.feedbackNex.gravandoInicio();
    }

    mediaRecorderNex.ondataavailable = (evento) => {
      if (evento.data && evento.data.size > 0) {
        audioChunksNex.push(evento.data);
      }
    };

    mediaRecorderNex.onstop = () => {
      clearInterval(timerGravacaoNex);
      timerGravacaoNex = null;

      if (audioStreamNex) {
        audioStreamNex.getTracks().forEach((track) => track.stop());
        audioStreamNex = null;
      }

      gravandoAudioNex = false;
      atualizarUIGravacaoNex();

      const blob = new Blob(audioChunksNex, {
        type: mediaRecorderNex?.mimeType || 'audio/webm'
      });

      audioBlobNex = blob;
      audioUrlNex = URL.createObjectURL(blob);

      mostrarPreviaAudioNex(audioUrlNex);

      const micBtn = document.getElementById('micBtn');
      if (micBtn) micBtn.style.display = 'none';
    };

    mediaRecorderNex.start();

    timerGravacaoNex = setInterval(() => {
      tempoGravacaoNex += 1;
      atualizarUIGravacaoNex();

      if (tempoGravacaoNex >= Drops.LIMITES.AUDIO) {
        pararGravacaoAudioNex();
      }
    }, 1000);
  } catch (erro) {
    gravandoAudioNex = false;
    atualizarUIGravacaoNex();
    alert('Não foi possível acessar o microfone.');
  }
}

// ⚠️ Sem bloqueio: se foi silenciado no MEIO da gravação,
//    deixa terminar normalmente (o envio é que vai ser bloqueado)
function pararGravacaoAudioNex() {
  if (!gravandoAudioNex || !mediaRecorderNex) return;

  gravandoAudioNex = false;
  atualizarUIGravacaoNex();

  // ⚠️ FEEDBACK: SÓ VIBRA ao parar a gravação (nunca som)
  if (typeof window.feedbackNex?.gravandoFim === 'function') {
    window.feedbackNex.gravandoFim();
  }

  if (timerGravacaoNex) {
    clearInterval(timerGravacaoNex);
    timerGravacaoNex = null;
  }

  if (mediaRecorderNex.state !== 'inactive') {
    mediaRecorderNex.stop();
  }
}

function toggleGravacaoAudioNex() {
  if (gravandoAudioNex) {
    pararGravacaoAudioNex();
  } else {
    iniciarGravacaoAudioNex();
  }
}

// ⚠️ BLOQUEIO: se fui silenciado por A, NÃO posso enviar áudio
function enviarAudioNex() {
  if (!audioUrlNex || !Drops.estado.conversaAtual) return;

  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) {
    limparPreviaAudioNex();
    return;
  }

  const conversaAtual = Drops.estado.conversaAtual;

  if (!conversas[conversaAtual]) {
    conversas[conversaAtual] = [];
  }

  conversas[conversaAtual].push({
    id: gerarIdMensagemNex(),
    timestamp: Date.now(),
    side: 'right',
    nome: 'Eu',
    avatar: 'EU',
    audio: audioUrlNex,
    data: new Date().toLocaleDateString('pt-BR'),
    hora: 'agora',
    status: 'enviado'
  });

  limparPreviaAudioNex();
  renderChat(conversaAtual);
}

// ============================================
// PLAYER DE ÁUDIO NA MENSAGEM
// ============================================
// (Sem bloqueio — é só play/pause de mensagem antiga)

function toggleAudioNex(btn) {
  const box = btn.closest('.audio-msg');
  if (!box) return;

  const player = box.querySelector('audio');
  const progress = box.querySelector('.audio-progress');
  const time = box.querySelector('.audio-time');

  if (!player || !progress || !time) return;

  document.querySelectorAll('.audio-msg audio').forEach((audioEl) => {
    if (audioEl !== player) {
      audioEl.pause();
      const otherBtn = audioEl
        .closest('.audio-msg')
        ?.querySelector('.audio-open-btn');
      if (otherBtn) otherBtn.innerHTML = '▶ Ouvir áudio';
    }
  });

  player.onloadedmetadata = () => {
    time.innerText = formatarTempoAudioNex(
      Math.floor(player.duration || 0)
    );
  };

  player.ontimeupdate = () => {
    if (!player.duration) return;
    const pct = (player.currentTime / player.duration) * 100;
    progress.style.width = `${pct}%`;
    time.innerText = formatarTempoAudioNex(Math.floor(player.currentTime));
  };

  player.onended = () => {
    progress.style.width = '0%';
    btn.innerHTML = '▶ Ouvir áudio';
    time.innerText = formatarTempoAudioNex(
      Math.floor(player.duration || 0)
    );
  };

  if (player.paused) {
    player.play();
    btn.innerHTML = '⏸ Pausar áudio';
  } else {
    player.pause();
    btn.innerHTML = '▶ Ouvir áudio';
  }
}
  // ============================================
// HELPERS — ESTADO DOS PREVIEWS
// ============================================

function temAudioNex() {
  return !!audioUrlNex;
}

function temMidiasNex() {
  return Array.isArray(previewMidiasNex) && previewMidiasNex.length > 0;
}

function temDocumentoNex() {
  return !!documentoPreviewNex;
}

function temLocalizacaoNex() {
  return !!localizacaoPreviaNex;
}

function limparTodosPreviewsNex() {
  limparPreviaAudioNex();

  if (typeof window.limparPreviaMidiaNex === 'function') {
    window.limparPreviaMidiaNex();
  }

  limparPreviaDocumentoNex();
  limparPreviaLocalizacaoNex();
}

// ⚠️ Getters/setters expostos pra o 05-nex-chat.js consultar estado
window.getPreviewMidiasNex = () => previewMidiasNex;
window.setPreviewMidiasNex = (v) => { previewMidiasNex = v; };

window.getPreviewMidiaNex = () => previewMidiaNex;
window.setPreviewMidiaNex = (v) => { previewMidiaNex = v; };

window.getDocumentoPreviewNex = () => documentoPreviewNex;
window.setDocumentoPreviewNex = (v) => { documentoPreviewNex = v; };

window.getLocalizacaoPreviaNex = () => localizacaoPreviaNex;
window.setLocalizacaoPreviaNex = (v) => { localizacaoPreviaNex = v; };

window.getAudioUrlNex = () => audioUrlNex;
window.getAudioBlobNex = () => audioBlobNex;

// ============================================
// ÁLBUM (SELEÇÃO MÚLTIPLA)
// ============================================

let albumSlotsNex = Array(12).fill(null);
let albumDeleteModeNex = false;

function atualizarAlbumModalNex() {
  const modal = document.getElementById('albumModalNex');
  const grid = document.getElementById('albumGridNex');
  const addBtn = document.getElementById('albumAddBtnNex');

  if (!modal || !grid || !addBtn) return;

  const preenchidos = albumSlotsNex.filter(Boolean).length;
  addBtn.classList.toggle('hidden', preenchidos >= 12);

  grid.innerHTML = albumSlotsNex
    .map((midia, index) => {
      if (!midia) {
        return `
          <div class="album-slot">
            <div class="album-slot-empty">+</div>
          </div>
        `;
      }

      return `
        <div class="album-slot ${albumDeleteModeNex ? 'selected-delete' : ''}">
          ${midia.type === 'video'
          ? `<video src="${midia.url}" muted playsinline></video>`
          : `<img src="${midia.url}" alt="">`
        }

          ${albumDeleteModeNex
          ? `<button type="button" class="album-slot-x" data-album-remove="${index}">✕</button>`
          : ''
        }
        </div>
      `;
    })
    .join('');
}

function fecharAlbumNex() {
  const modal = document.getElementById('albumModalNex');
  if (!modal) return;

  modal.hidden = true;
  modal.style.setProperty('display', 'none', 'important');
  modal.style.visibility = 'hidden';
  modal.style.opacity = '0';
  modal.style.pointerEvents = 'none';

  albumDeleteModeNex = false;
}

function toggleExcluirAlbumNex() {
  albumDeleteModeNex = !albumDeleteModeNex;
  atualizarAlbumModalNex();
}

function removerSlotAlbumNex(index) {
  if (index < 0 || index >= albumSlotsNex.length) return;

  albumSlotsNex[index] = null;
  albumDeleteModeNex = false;
  atualizarAlbumModalNex();
}

// ⚠️ BLOQUEIO: B silenciado não pode nem abrir o seletor de álbum
function abrirAlbumNex() {
  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) return;

  const menu = document.getElementById('menuAnexoNex');
  if (menu) menu.style.display = 'none';

  const modal = document.getElementById('albumModalNex');
  if (!modal) return;

  modal.hidden = false;
  modal.style.setProperty('display', 'block', 'important');
  modal.style.visibility = 'visible';
  modal.style.opacity = '1';
  modal.style.pointerEvents = 'auto';

  albumDeleteModeNex = false;
  atualizarAlbumModalNex();
}

// ⚠️ BLOQUEIO: defesa em profundidade — não envia álbum
function enviarAlbumNex() {
  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) {
    fecharAlbumNex();
    return;
  }

  const midias = albumSlotsNex
    .filter(Boolean)
    .map((item) => ({
      url: item.url,
      type: item.type === 'video' ? 'video' : 'imagem'
    }));

  const conversaAtual = Drops.estado.conversaAtual;
  if (!midias.length || !conversaAtual) return;

  if (!conversas[conversaAtual]) {
    conversas[conversaAtual] = [];
  }

  conversas[conversaAtual].push({
    id: gerarIdMensagemNex(),
    timestamp: Date.now(),
    side: 'right',
    nome: 'Eu',
    avatar: 'EU',
    data: new Date().toLocaleDateString('pt-BR'),
    hora: new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit'
    }),
    status: 'enviado',
    anexo: {
      type: 'album',
      midias: [...midias],
      urls: midias.map((item) => item.url)
    }
  });

  fecharAlbumNex();
  renderChat(conversaAtual);
}

// ============================================
// MENU DE ANEXO / CÂMERA LATERAL
// ============================================
// (Sem bloqueio — só abre/fecha os menus visuais.
//  O bloqueio real acontece nos handlers de cada ação.)

function abrirCameraMenuNex() {
  const menuAnexo = document.getElementById('menuAnexoNex');
  const menuCamera = document.getElementById('menuCameraLateralNex');

  if (menuAnexo) menuAnexo.style.display = 'none';
  if (menuCamera) menuCamera.classList.add('aberto');
}

function fecharCameraMenuNex() {
  const menuCamera = document.getElementById('menuCameraLateralNex');
  if (menuCamera) menuCamera.classList.remove('aberto');
}
  // ⚠️ BLOQUEIO: câmera de foto
function abrirCameraFotoNex() {
  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) {
    fecharCameraMenuNex();
    return;
  }

  fecharCameraMenuNex();
  document.getElementById('inputCameraFotoNex')?.click();
}

// ⚠️ BLOQUEIO: câmera de vídeo
function abrirCameraVideoNex() {
  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) {
    fecharCameraMenuNex();
    return;
  }

  fecharCameraMenuNex();
  document.getElementById('inputCameraVideoNex')?.click();
}

// ⚠️ BLOQUEIO: helper que abre o seletor de arquivos
//    Se bloquear aqui, todos os fluxos que dependem dele
//    (docs, mídias) ficam bloqueados automaticamente.
function abrirSeletorArquivoNex(id) {
  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) return;

  const input = document.getElementById(id);
  if (!input) return;

  input.value = '';

  if (typeof input.showPicker === 'function') {
    try {
      input.showPicker();
      return;
    } catch (e) {}
  }

  input.click();
}

// ⚠️ BLOQUEIO: selecionar múltiplas mídias da galeria
function abrirMidiasNex() {
  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) {
    const menu = document.getElementById('menuAnexoNex');
    if (menu) menu.style.display = 'none';
    return;
  }

  const menu = document.getElementById('menuAnexoNex');
  if (menu) menu.style.display = 'none';

  abrirSeletorArquivoNex('inputMidiasNex');
}

// ⚠️ BLOQUEIO: anexos (docs, localização)
//    (Localização já é bloqueada em capturarLocalizacaoFixaNex,
//     mas reforçamos aqui por defesa em profundidade.)
function abrirAnexoNex(tipo) {
  // ⚠️ BLOQUEIO DE SILENCIAMENTO
  if (bloquearSeSilenciadoNex()) {
    const menu = document.getElementById('menuAnexoNex');
    if (menu) menu.style.display = 'none';
    return;
  }

  const menu = document.getElementById('menuAnexoNex');
  if (menu) menu.style.display = 'none';

  if (tipo === 'docs') {
    abrirSeletorArquivoNex('inputDocsNex');
    return;
  }

  if (tipo === 'localizacao') {
    capturarLocalizacaoFixaNex();
    return;
  }
}

// (Sem bloqueio — só abre/fecha o menu visual)
function toggleMenuAnexoNex() {
  const menu = document.getElementById('menuAnexoNex');
  if (!menu) return;

  if (menu.style.display === 'flex') {
    menu.style.display = 'none';
  } else {
    menu.style.display = 'flex';
  }
}

// (Sem bloqueio — só fecha o menu ao clicar fora)
document.addEventListener('click', (e) => {
  const menu = document.getElementById('menuAnexoNex');
  const btn = document.getElementById('btnAnexoNex');

  if (!menu || !btn) return;

  const clicouNoMenu = menu.contains(e.target);
  const clicouNoBotao = btn.contains(e.target);

  if (!clicouNoMenu && !clicouNoBotao) {
    menu.style.display = 'none';
  }
});
    // ============================================
  // INPUTS (câmera, docs, mídias)
  // ============================================
  // ⚠️ DEFESA EM PROFUNDIDADE: mesmo que alguém force o `input.click()`
  //    pelo console, o handler de `change` ainda bloqueia se estiver
  //    silenciado. Assim não tem brecha.

  function initInputsNex() {
    // ============================================
    // Câmera foto
    // ============================================
    const inputCameraFotoNex = document.getElementById('inputCameraFotoNex');
    if (inputCameraFotoNex) {
      inputCameraFotoNex.addEventListener('change', async () => {
        // ⚠️ BLOQUEIO DE SILENCIAMENTO
        if (bloquearSeSilenciadoNex()) {
          inputCameraFotoNex.value = '';
          return;
        }

        const file = inputCameraFotoNex.files?.[0];
        if (!file) return;

        const arquivoComprimido = await window.comprimirImagemNex?.(file) || file;
        const url = URL.createObjectURL(arquivoComprimido);
        previewMidiaNex = { type: 'imagem', url, _file: arquivoComprimido };
        mostrarPreviaMidiaNex(previewMidiaNex);
      });
    }

    // ============================================
    // Câmera vídeo
    // ============================================
    const inputCameraVideoNex = document.getElementById('inputCameraVideoNex');
    if (inputCameraVideoNex) {
      inputCameraVideoNex.addEventListener('change', async () => {
        // ⚠️ BLOQUEIO DE SILENCIAMENTO
        if (bloquearSeSilenciadoNex()) {
          inputCameraVideoNex.value = '';
          return;
        }

        const file = inputCameraVideoNex.files?.[0];
        if (!file) return;

        const url = URL.createObjectURL(file);
        previewMidiaNex = { type: 'video', url, _file: file };
        mostrarPreviaMidiaNex(previewMidiaNex);
      });
    }

    // ============================================
    // Docs (PDF)
    // ============================================
    const inputDocsNex = document.getElementById('inputDocsNex');
    if (inputDocsNex) {
      inputDocsNex.addEventListener('change', async () => {
        // ⚠️ BLOQUEIO DE SILENCIAMENTO
        if (bloquearSeSilenciadoNex()) {
          inputDocsNex.value = '';
          return;
        }

        const file = inputDocsNex.files?.[0];
        if (!file) return;

        if (
          file.type !== 'application/pdf' &&
          !file.name.toLowerCase().endsWith('.pdf')
        ) {
          window.mostrarToastNex?.('Por enquanto esse botão aceita PDF.', 'info');
          inputDocsNex.value = '';
          return;
        }

        const reader = new FileReader();
        reader.onload = async (e) => {
          const url = e.target.result;

          documentoPreviewNex = {
            type: 'pdf',
            url,
            name: file.name,
            size: file.size,
            thumbnail: '',
            loadingThumbnail: true
          };

          mostrarPreviaDocumentoNex(documentoPreviewNex);

          const thumb = await gerarMiniaturaPdfNex(file);

          if (!documentoPreviewNex || documentoPreviewNex.url !== url) return;

          documentoPreviewNex = {
            ...documentoPreviewNex,
            loadingThumbnail: false,
            thumbnail: thumb || ''
          };

          mostrarPreviaDocumentoNex(documentoPreviewNex);
        };
        reader.readAsDataURL(file);

        inputDocsNex.value = '';
      });
    }

    // ============================================
    // Múltiplas mídias (envio direto)
    // ============================================
    const inputMidiasNex = document.getElementById('inputMidiasNex');
    if (inputMidiasNex) {
      inputMidiasNex.addEventListener('change', () => {
        // ⚠️ BLOQUEIO DE SILENCIAMENTO
        if (bloquearSeSilenciadoNex()) {
          inputMidiasNex.value = '';
          return;
        }

        const files = Array.from(inputMidiasNex.files || []);
        if (!files.length) return;

        const previewMidias = files.map((file) => ({
          type: file.type.startsWith('video/') ? 'video' : 'imagem',
          url: URL.createObjectURL(file),
          _file: file
        }));

        if (!previewMidias.length) return;

        previewMidiasNex = previewMidias;
        mostrarPreviewMidiasNex();
      });
    }
  }

  // ============================================
  // EXPÕE GLOBALMENTE
  // ============================================

  window.montarAnexosHTMLNex = montarAnexosHTMLNex;
  window.buscarCapaNex = buscarCapaNex;

  window.abrirMidiaComContextoNex = function (url, tipo, msgId, midiaIndex) {
    if (typeof window.abrirMidiaChatNex === 'function') {
      window.abrirMidiaChatNex(url, tipo, {
        mensagemId: String(msgId || ''),
        midiaIndex: Number(midiaIndex || 0)
      });
    }
  };

  // Previews de mídia
  window.mostrarPreviaMidiaNex = mostrarPreviaMidiaNex;
  window.limparPreviaMidiaNex = limparPreviaMidiaNex;
  window.abrirPreviewMidiaNex = abrirPreviewMidiaNex;
  window.mostrarPreviewMidiasNex = mostrarPreviewMidiasNex;
  window.toggleExcluirMidiasNex = toggleExcluirMidiasNex;
  window.removerMidiaPreviewNex = removerMidiaPreviewNex;
  window.abrirMidiaPreviewNex = abrirMidiaPreviewNex;

  // Previews de documento
  window.mostrarPreviaDocumentoNex = mostrarPreviaDocumentoNex;
  window.limparPreviaDocumentoNex = limparPreviaDocumentoNex;

  // Previews de localização
  window.mostrarPreviaLocalizacaoNex = mostrarPreviaLocalizacaoNex;
  window.capturarLocalizacaoFixaNex = capturarLocalizacaoFixaNex;
  window.limparPreviaLocalizacaoNex = limparPreviaLocalizacaoNex;
  window.abrirMapaLocalizacaoNex = abrirMapaLocalizacaoNex;

  // Áudio
  window.toggleGravacaoAudioNex = toggleGravacaoAudioNex;
  window.pararGravacaoAudioNex = pararGravacaoAudioNex;
  window.enviarAudioNex = enviarAudioNex;
  window.toggleAudioNex = toggleAudioNex;

  // Câmera e anexos
  window.abrirCameraMenuNex = abrirCameraMenuNex;
  window.fecharCameraMenuNex = fecharCameraMenuNex;
  window.abrirCameraFotoNex = abrirCameraFotoNex;
  window.abrirCameraVideoNex = abrirCameraVideoNex;
  window.abrirMidiasNex = abrirMidiasNex;
  window.abrirAnexoNex = abrirAnexoNex;
  window.toggleMenuAnexoNex = toggleMenuAnexoNex;

  // Helpers de estado
  window.temAudioNex = temAudioNex;
  window.temMidiasNex = temMidiasNex;
  window.temDocumentoNex = temDocumentoNex;
  window.temLocalizacaoNex = temLocalizacaoNex;
  window.limparTodosPreviewsNex = limparTodosPreviewsNex;

  // ⚠️ Helper de bloqueio exposto pra debug
  window.__bloquearSeSilenciadoNex = bloquearSeSilenciadoNex;

  // ============================================
  // INICIALIZAÇÃO
  // ============================================

  document.addEventListener('DOMContentLoaded', () => {
    initInputsNex();
  });

  console.log('📎 06-nex-midia.js completo (silenciamento aplicado em todos os fluxos de envio)');

})();

// Fechar menu de câmera ao clicar fora
document.addEventListener('click', function(event) {
  const menuCamera = document.getElementById('menuCameraLateralNex');
  if (menuCamera && menuCamera.classList.contains('aberto')) {
    if (!menuCamera.contains(event.target)) {
      // Impede que o clique no botão que abre o menu o feche imediatamente
      const isBotaoAbrir = event.target.closest('.anexo-item'); 
      if (!isBotaoAbrir) {
        fecharCameraMenuNex();
      }
    }
  }
});

// --- CORREÇÃO CAPACITOR CAMERA PLUGIN (CÂMERA NATIVA) ---
setTimeout(() => {
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Camera) {
    const { Camera } = window.Capacitor.Plugins;

    window.abrirCameraFotoNex = async function() {
      if (window.bloquearSeSilenciadoNex && window.bloquearSeSilenciadoNex()) {
        if (window.fecharCameraMenuNex) window.fecharCameraMenuNex();
        return;
      }
      if (window.fecharCameraMenuNex) window.fecharCameraMenuNex();
      
      try {
        const photo = await Camera.getPhoto({
          quality: 90,
          allowEditing: false,
          resultType: 'dataUrl',
          source: 'CAMERA'
        });
        const res = await fetch(photo.dataUrl);
        const blob = await res.blob();
        const file = new File([blob], "foto_" + Date.now() + ".jpeg", { type: "image/jpeg" });
        const dt = new DataTransfer();
        dt.items.add(file);
        const input = document.getElementById('inputCameraFotoNex');
        if (input) {
          input.files = dt.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } catch (e) {
        console.log('Câmera cancelada', e);
      }
    };

    window.abrirCameraVideoNex = async function() {
      if (window.bloquearSeSilenciadoNex && window.bloquearSeSilenciadoNex()) {
        if (window.fecharCameraMenuNex) window.fecharCameraMenuNex();
        return;
      }
      if (window.fecharCameraMenuNex) window.fecharCameraMenuNex();
      
      try {
        const video = await Camera.recordVideo();
        const res = await fetch(video.webPath);
        const blob = await res.blob();
        const file = new File([blob], "video_" + Date.now() + ".mp4", { type: blob.type });
        const dt = new DataTransfer();
        dt.items.add(file);
        const input = document.getElementById('inputCameraVideoNex');
        if (input) {
          input.files = dt.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } catch (e) {
        console.log('Câmera de vídeo cancelada', e);
      }
    };
  }
}, 1000);


// --- CORREÇÃO PARA ABRIR PDF NO ANDROID ---
window.abrirPdfNativo = function(url) {
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
    window.Capacitor.Plugins.Browser.open({ url: url });
  } else {
    window.open(url, '_blank');
  }
};

// --- FIX 3: FORÇAR O PDF A ABRIR USANDO O VISUALIZADOR DO GOOGLE ---
window.abrirPdfNativo = function(url) {
  const viewerUrl = 'https://docs.google.com/viewer?url=' + encodeURIComponent(url) + '&embedded=true';
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
    window.Capacitor.Plugins.Browser.open({ url: viewerUrl });
  } else {
    window.open(viewerUrl, '_blank');
  }
};


// --- FIX DEFINITIVO PARA PDF VIA NAVEGADOR ---
window.abrirPdfNativo = async function(url) {
  if (!url) {
    console.warn('URL do PDF vazia.');
    return;
  }
  
  // Tenta abrir usando o plugin Browser do Capacitor
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
    try {
      await window.Capacitor.Plugins.Browser.open({ url: url });
      console.log('Navegador aberto com a URL do PDF');
    } catch (e) {
      console.error('Erro ao abrir no navegador:', e);
      window.open(url, '_blank');
    }
  } else {
    // Fallback para navegador web normal
    window.open(url, '_blank');
  }
};

// --- FIX DEFINITIVO PARA PDF VIA NAVEGADOR EXTERNO ---
window.abrirPdfNativo = function(url) {
  if (!url) return;
  
  // Tenta usar o plugin do Capacitor para abrir no navegador do celular
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
    window.Capacitor.Plugins.Browser.open({ url: url }).catch(function(e) {
      console.error('Erro no Browser plugin:', e);
      window.open(url, '_system');
    });
  } else {
    // Se não tiver o plugin, abre no navegador padrão
    window.open(url, '_system');
  }
};

// --- FIX DEFINITIVO PARA PDF (SOBRESCREVE A FUNÇÃO ANTIGA) ---
window.abrirPdfNativo = async function(url) {
  if (!url) return;
  
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem && window.Capacitor.Plugins.FileOpener) {
    const { Filesystem, Directory } = window.Capacitor.Plugins;
    const { FileOpener } = window.Capacitor.Plugins;
    
    try {
      const nomeArquivo = 'documento_' + Date.now() + '.pdf';
      console.log('Baixando PDF para:', nomeArquivo);
      
      const resultado = await Filesystem.downloadFile({
        url: url,
        path: nomeArquivo,
        directory: Directory.Cache
      });
      
      if (resultado && resultado.path) {
        console.log('Abrindo arquivo nativo...');
        await FileOpener.open({
          filePath: resultado.path,
          contentType: 'application/pdf'
        });
      }
    } catch (e) {
      console.error('Erro ao abrir PDF nativo:', e);
      window.open(url, '_system');
    }
  } else {
    window.open(url, '_system');
  }
};

// --- FIX DEFINITIVO: Baixa o PDF via Fetch e abre no leitor nativo ---
window.abrirPdfNativo = async function(url) {
  if (!url) return;
  
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem && window.Capacitor.Plugins.FileOpener) {
    const { Filesystem, Directory } = window.Capacitor.Plugins;
    const { FileOpener } = window.Capacitor.Plugins;
    
    try {
      console.log('Baixando PDF via fetch:', url);
      // 1. Baixa o arquivo usando o navegador
      const response = await fetch(url);
      const blob = await response.blob();
      
      // 2. Converte para Base64
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const nomeArquivo = 'documento_' + Date.now() + '.pdf';
      
      // 3. Salva no cache do celular
      const resultado = await Filesystem.writeFile({
        path: nomeArquivo,
        data: base64,
        directory: Directory.Cache
      });
      
      // 4. Abre o arquivo usando o URI nativo
      if (resultado && resultado.uri) {
        console.log('Abrindo PDF no leitor nativo...');
        await FileOpener.open({
          filePath: resultado.uri,
          contentType: 'application/pdf'
        });
      }
    } catch (e) {
      console.error('Erro ao abrir PDF:', e);
      alert('Erro ao abrir arquivo: ' + e.message);
      // Fallback: tenta abrir o link direto
      window.open(url, '_system');
    }
  } else {
    window.open(url, '_system');
  }
};

// --- FIX DEFINITIVO: PDF NATIVO VIA FETCH E FILESYSTEM ---
window.abrirPdfNativo = async function(url) {
  if (!url) return;
  
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem && window.Capacitor.Plugins.FileOpener) {
    const { Filesystem } = window.Capacitor.Plugins;
    const { FileOpener } = window.Capacitor.Plugins;
    
    try {
      console.log('Baixando PDF via fetch:', url);
      const response = await fetch(url);
      const blob = await response.blob();
      
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const nomeArquivo = 'documento_' + Date.now() + '.pdf';
      
      const resultado = await Filesystem.writeFile({
        path: nomeArquivo,
        data: base64,
        directory: 'CACHE',
        recursive: true
      });
      
      console.log('Arquivo salvo em:', resultado.uri);
      
      if (resultado && resultado.uri) {
        await FileOpener.open({
          filePath: resultado.uri,
          contentType: 'application/pdf'
        });
      }
    } catch (e) {
      console.error('Erro ao abrir PDF:', e);
      alert('Erro ao abrir arquivo: ' + e.message);
    }
  } else {
    window.open(url, '_system');
  }
};

// --- FIX DEFINITIVO: PDF NATIVO (Método correto: openFile) ---
window.abrirPdfNativo = async function(url) {
  if (!url) return;
  
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem && window.Capacitor.Plugins.FileOpener) {
    const { Filesystem } = window.Capacitor.Plugins;
    const { FileOpener } = window.Capacitor.Plugins;
    
    try {
      console.log('Baixando PDF:', url);
      const response = await fetch(url);
      const blob = await response.blob();
      
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const nomeArquivo = 'documento_' + Date.now() + '.pdf';
      
      const resultado = await Filesystem.writeFile({
        path: nomeArquivo,
        data: base64,
        directory: 'CACHE',
        recursive: true
      });
      
      console.log('Arquivo salvo em:', resultado.uri);
      
      if (resultado && resultado.uri) {
        // AQUI ESTÁ A CORREÇÃO: openFile com 'path'
        await FileOpener.openFile({
          path: resultado.uri,
          mimeType: 'application/pdf'
        });
      }
    } catch (e) {
      console.error('Erro ao abrir PDF:', e);
      alert('Erro ao abrir arquivo: ' + e.message);
    }
  } else {
    window.open(url, '_system');
  }
};
