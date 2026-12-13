"use strict";
/* Frame-buster (baseline A39/A7): frame-ancestors só vale por header
   (o servidor já o envia via Helmet); na meta CSP a diretiva é ignorada
   e gera mensagem no console. Se o painel for embutido em iframe de
   outra origem, ele se recusa a renderizar dentro do quadro. */
if (window.top !== window.self) {
  try {
    window.top.location.href = window.self.location.href;
  } catch (e) {
    document.documentElement.textContent = "";
  }
}
