# ◈ open HoDroid

Transforma um celular Android velho em **servidor caseiro**, **painel Stream Deck** e **segunda tela do PC** — juntando o melhor de três projetos de código aberto.

| Módulo | Inspirado em | O que faz |
|---|---|---|
| 📁 **Arquivos** | Homedroid | Servidor de arquivos: enviar, baixar, navegar e apagar pelo navegador |
| 🎛️ **Deck** | PhoneBox | Painel de widgets: relógio, música, sistema, armazenamento e atalhos (link, texto, comando, teclas, mídia, programas…) |
| ⌨️ **Terminal** | Homedroid | Executa comandos no servidor direto do navegador |
| 📊 **Sistema** | Homedroid | CPU, memória e informações da máquina em tempo real |
| 📝 **Notas** | Homedroid | Anotações salvas automaticamente no servidor |
| 🖥️ **Tela** | Weylus | Conecta à tela estendida do Weylus no PC |
| ⚙️ **Ajustes** | Homedroid | Skins/temas (escuro, claro, meia-noite, floresta, terminal) |

## Como rodar

Pré-requisito: [Node.js](https://nodejs.org) 18+.

```bash
npm start
# abre http://127.0.0.1:8780
```

Variáveis de ambiente:
- `PORT` (padrão `8780`)
- `HOST` (padrão `127.0.0.1` — use `0.0.0.0` pra acessar de outros aparelhos da rede, ex.: do celular)

Os arquivos do servidor ficam em `storage/` e as configurações em `data/`.

## Arquitetura

```
open-hodroid/
├── server/server.js   # servidor HTTP + APIs (zero dependências)
├── ui/                # painel web (HTML/CSS/JS puro)
│   ├── index.html
│   ├── style.css
│   └── app.js
├── storage/           # arquivos servidos
└── data/              # configurações (deck.json)
```

A ideia é rodar tudo **no celular**: o mesmo painel web é servido localmente pelo app Android (WebView), como o Homedroid e o PhoneBox fazem.

## Roadmap

- [ ] Empacotar como APK Android (WebView + servidor embutido)
- [ ] Módulo SSH / terminal
- [ ] Rodar comandos/macros no PC pelo painel (agente)
- [ ] Integração real com o servidor Weylus (streaming de tela)
- [ ] Widgets de status do celular (bateria, temperatura, rede)
- [ ] Skins importáveis

## Créditos

Este projeto reúne ideias e conceitos de:

- [Homedroid](https://github.com/sudiptacmd/homedroid) (GPL-3.0) — interface, skins e conceito de servidor caseiro
- [PhoneBox](https://github.com/ersinkoc/phonebox) (MIT) — conceito de painel/deck
- [Weylus](https://github.com/H-M-H/Weylus) (AGPL-3.0) — conceito de segunda tela

## Licença

AGPL-3.0-or-later. Veja [LICENSE](LICENSE).
