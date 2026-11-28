// Gera artefatos/entrega-tech-challenge-fase-3.pdf: capa, sumário, Documentação Técnica e Relatório Técnico.
// O Markdown vira HTML com o marked, os diagramas mermaid são desenhados no próprio Chrome, e o Chrome headless
// imprime o PDF. Uso, a partir desta pasta: npm install && npm run gerar
// O Chrome é procurado nos caminhos padrão do Windows, do Linux e do macOS, ou em CHROME (variável de ambiente).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Marked } from "marked";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "..", "..");
const REPOSITORIO = "https://github.com/c-nnett/prova-sub-fase-3";
const SAIDA_HTML = join(AQUI, "entrega.html");
const SAIDA_PDF = join(RAIZ, "artefatos", "entrega-tech-challenge-fase-3.pdf");

const DOCUMENTOS = [
  { arquivo: "docs/documentacao-tecnica.md", id: "documentacao" },
  { arquivo: "docs/relatorio-tecnico.md", id: "relatorio" },
];

const escapar = (texto) =>
  texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const ancora = (prefixo, texto) =>
  `${prefixo}-` +
  texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

// Links relativos viram links do GitHub (o PDF sai do repositório); imagens relativas viram arquivos locais.
function resolverLink(href, origem) {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const alvo = relative(RAIZ, resolve(RAIZ, dirname(origem), href)).replace(/\\/g, "/");
  return `${REPOSITORIO}/blob/master/${alvo}`;
}

function converter({ arquivo, id }, sumario) {
  const marked = new Marked();
  marked.use({
    renderer: {
      code({ text, lang }) {
        if (lang === "mermaid") return `<pre class="mermaid">${escapar(text)}</pre>`;
        return `<pre><code>${escapar(text)}</code></pre>`;
      },
      heading({ tokens, depth, text }) {
        const conteudo = this.parser.parseInline(tokens);
        const idDoTitulo = ancora(id, text);
        if (depth <= 2) sumario.push({ depth, texto: text.replace(/`/g, ""), id: idDoTitulo });
        return `<h${depth} id="${idDoTitulo}">${conteudo}</h${depth}>`;
      },
      link({ href, title, tokens }) {
        const destino = resolverLink(href, arquivo);
        const titulo = title ? ` title="${escapar(title)}"` : "";
        return `<a href="${escapar(destino)}"${titulo}>${this.parser.parseInline(tokens)}</a>`;
      },
      image({ href, text }) {
        const local = pathToFileURL(resolve(RAIZ, dirname(arquivo), href)).href;
        return `<figure><img src="${local}" alt="${escapar(text)}"><figcaption>${escapar(text)}</figcaption></figure>`;
      },
    },
  });
  return `<section class="documento" id="${id}">${marked.parse(readFileSync(join(RAIZ, arquivo), "utf8"))}</section>`;
}

const sumario = [];
const corpo = DOCUMENTOS.map((documento) => converter(documento, sumario)).join("\n");
const itensDoSumario = sumario
  .map((item) => `<li class="nivel-${item.depth}"><a href="#${item.id}">${escapar(item.texto)}</a></li>`)
  .join("\n");
const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const mermaidJs = pathToFileURL(join(AQUI, "node_modules", "mermaid", "dist", "mermaid.min.js")).href;

const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>AgendaBeleza API — Tech Challenge Java, Fase 3</title>
<style>
  @page { size: A4; margin: 18mm 16mm 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #1d1d1f; }
  h1, h2, h3, h4 { color: #222; line-height: 1.25; break-after: avoid; }
  h1 { font-size: 20pt; border-bottom: 2px solid #6b5bd2; padding-bottom: 4pt; }
  h2 { font-size: 14pt; margin-top: 18pt; border-bottom: 1px solid #ddd; padding-bottom: 2pt; }
  h3 { font-size: 11.5pt; margin-top: 12pt; }
  a { color: #4a3cb5; text-decoration: none; }
  code { font-family: Consolas, "Courier New", monospace; font-size: 8.8pt; background: #f3f2f8; padding: 0 2pt; border-radius: 2pt; }
  pre { background: #f6f6f9; border: 1px solid #e3e3ea; border-radius: 4pt; padding: 6pt 8pt; white-space: pre-wrap; word-break: break-word; break-inside: avoid; }
  pre code { background: none; padding: 0; }
  pre.mermaid { background: none; border: none; text-align: center; }
  table { border-collapse: collapse; width: 100%; margin: 6pt 0; font-size: 8.8pt; break-inside: auto; }
  tr { break-inside: avoid; }
  th, td { border: 1px solid #d9d9e0; padding: 3pt 5pt; vertical-align: top; text-align: left; }
  th { background: #efedf9; }
  figure { margin: 10pt 0; text-align: center; break-inside: avoid; }
  figure img { max-width: 100%; border: 1px solid #ccc; }
  figcaption { font-size: 8.5pt; color: #555; margin-top: 3pt; }
  .capa { height: 255mm; display: flex; flex-direction: column; justify-content: center; break-after: page; }
  .capa h1 { font-size: 30pt; border: none; margin-bottom: 4pt; }
  .capa .subtitulo { font-size: 14pt; color: #555; margin-bottom: 30pt; }
  .capa table { font-size: 10.5pt; width: auto; }
  .capa td:first-child { font-weight: 600; white-space: nowrap; }
  .sumario { break-after: page; }
  .sumario ul { list-style: none; padding-left: 0; }
  .sumario li.nivel-1 { font-weight: 600; margin-top: 8pt; }
  .sumario li.nivel-2 { padding-left: 14pt; }
  .documento { break-before: page; }
</style>
</head>
<body>
<section class="capa">
  <h1>AgendaBeleza API</h1>
  <div class="subtitulo">Tech Challenge Java — Fase 3 (Substitutiva) · FIAP</div>
  <table>
    <tr><td>Repositório (público)</td><td><a href="${REPOSITORIO}">${REPOSITORIO}</a></td></tr>
    <tr><td>API em produção</td><td><a href="https://143-95-161-158.sslip.io/api/v1">https://143-95-161-158.sslip.io/api/v1</a></td></tr>
    <tr><td>Swagger</td><td><a href="https://143-95-161-158.sslip.io/swagger-ui.html">https://143-95-161-158.sslip.io/swagger-ui.html</a></td></tr>
    <tr><td>Javadoc</td><td><a href="https://c-nnett.github.io/prova-sub-fase-3/">https://c-nnett.github.io/prova-sub-fase-3/</a></td></tr>
    <tr><td>Conteúdo</td><td>Documentação Técnica do sistema e da API · Relatório Técnico</td></tr>
    <tr><td>Data</td><td>${hoje}</td></tr>
  </table>
</section>
<nav class="sumario">
  <h1>Sumário</h1>
  <ul>${itensDoSumario}</ul>
</nav>
${corpo}
<script src="${mermaidJs}"></script>
<script>
  mermaid.initialize({ startOnLoad: false, theme: "neutral", flowchart: { htmlLabels: true }, securityLevel: "loose" });
  mermaid.run({ querySelector: "pre.mermaid" }).then(() => { document.body.dataset.pronto = "sim"; });
</script>
</body>
</html>`;

writeFileSync(SAIDA_HTML, html, "utf8");

const candidatos = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
const chrome = candidatos.find((caminho) => existsSync(caminho));
if (!chrome) throw new Error("Chrome não encontrado: defina a variável CHROME com o caminho do executável.");

execFileSync(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--allow-file-access-from-files",
  "--no-pdf-header-footer",
  "--virtual-time-budget=20000",
  `--print-to-pdf=${SAIDA_PDF}`,
  pathToFileURL(SAIDA_HTML).href,
], { stdio: "inherit" });

console.log(`PDF gerado: ${relative(RAIZ, SAIDA_PDF)}`);
