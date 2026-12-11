/* Serviço de produção: repositório sobre o Vercel Blob. Criado sob demanda (os testes injetam outro). */
import { criarServico } from './servico.js';
import { criarRepositorio } from './repositorio.js';
import { criarBlobVercel } from './blob-vercel.js';

let servico = null;
export default function servicoPadrao() {
  return servico || (servico = criarServico(criarRepositorio(criarBlobVercel())));
};
