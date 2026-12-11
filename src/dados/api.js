/* Conversa com as funções do site (api/): lê e grava o histórico no Vercel Blob.
 * Toda escrita envia a revisão lida (base); se outra pessoa gravou antes, o servidor responde 409. */
import { dadosVazios, validar } from '../dominio/historico.js';

const estado = { revisao: null, para: 'importador' };

function erroDaApi(status, corpo) {
  const e = new Error((corpo && corpo.erro) || 'O site não respondeu como esperado (erro ' + status + ').');
  e.status = status; e.conflito = status === 409;
  return e;
}

async function chamar(metodo, url, corpo) {
  const op = { method: metodo, headers: { 'Content-Type': 'application/json' }, cache: 'no-store' };
  if (corpo !== undefined) op.body = JSON.stringify(corpo);
  const r = await fetch(url, op);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw erroDaApi(r.status, j);
  return j;
}

async function carregar() {
  const info = await chamar('GET', '/api/historico?para=' + estado.para);
  if (!info || !('revisao' in info)) throw erroDaApi(0, null);
  estado.revisao = info.revisao;
  if (!info.url) return dadosVazios();                  // site ainda sem nenhuma importação
  const r = await fetch(info.url, { cache: 'no-store' });
  if (!r.ok) throw erroDaApi(r.status, null);
  return validar(await r.json());
}

async function recarregar(extra) { return { dados: await carregar(), ...extra }; }

/* Promise<{ dados }>; rejeita (com e.status) se o site não responder */
export function iniciar(opcoes) {
  estado.para = opcoes && opcoes.para === 'painel' ? 'painel' : 'importador';
  return recarregar();
}

export function revisao() { return estado.revisao; }

/* Promise<{ status: 'gravado', dados, removidas }> */
export async function gravarImportacao(resultado) {
  const r = await chamar('POST', '/api/importacoes', { base: estado.revisao, resultado });
  return recarregar({ status: 'gravado', removidas: r.removidas || [] });
}

export async function remover(id) {
  await chamar('DELETE', '/api/importacoes?id=' + encodeURIComponent(id) + '&base=' + encodeURIComponent(estado.revisao || ''));
  return recarregar();
}

export async function substituir(dados) {
  await chamar('PUT', '/api/historico', { base: estado.revisao, dados });
  return recarregar();
}

export async function listarCopias() { return (await chamar('GET', '/api/copias')).copias; }

export async function restaurarCopia(nome) {
  await chamar('POST', '/api/copias', { base: estado.revisao, copia: nome });
  return recarregar();
}
